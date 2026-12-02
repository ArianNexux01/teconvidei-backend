import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';
import { PaymentStatus } from '@prisma/client';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { CheckoutDto } from '../dtos/billing.dto';
import { PlanService } from './plan.service';
import { EterimClient, EterimStatus } from './eterim.client';

/** Mínimo aceite pela Eterim, em Kwanzas. */
const MIN_AMOUNT_KZ = 100;

const STATUS_FROM_ETERIM: Record<EterimStatus, PaymentStatus> = {
  pending: 'PENDING',
  paid: 'PAID',
  expired: 'EXPIRED',
  failed: 'FAILED',
  cancelled: 'CANCELLED',
};

const STATUS_FROM_EVENT: Record<string, PaymentStatus> = {
  'transaction.paid': 'PAID',
  'transaction.failed': 'FAILED',
  'transaction.cancelled': 'CANCELLED',
  'transaction.expired': 'EXPIRED',
};

export interface EterimWebhookEvent {
  event: string;
  transaction_id: string;
  amount?: number;
  status?: string;
  paid_at?: string;
}

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly plans: PlanService,
    private readonly eterim: EterimClient,
    private readonly config: ConfigService,
  ) {}

  /** Cria o pagamento do plano escolhido e devolve o link (ou a referência) para o cliente pagar. */
  async checkout(user: CurrentUserData, dto: CheckoutDto) {
    await this.access.assertWeddingAccess(user, dto.weddingId);

    if (!this.eterim.available) {
      throw new ServiceUnavailableException('Os pagamentos ainda não estão disponíveis.');
    }

    const plan = await this.plans.findActiveByCode(dto.planCode);
    if (!plan || plan.priceKz <= 0) {
      throw new BadRequestException('Plano inválido.');
    }

    const wedding = await this.prisma.wedding.findUnique({
      where: { id: dto.weddingId },
      select: { id: true, plan: { select: { priceKz: true } } },
    });
    const currentPrice = wedding?.plan?.priceKz ?? 0;

    if (currentPrice >= plan.priceKz) {
      throw new ConflictException('Este evento já tem este plano ou um superior.');
    }

    // Upgrade: só paga a diferença para o plano anterior
    const amountKz = plan.priceKz - currentPrice;
    if (amountKz < MIN_AMOUNT_KZ) {
      throw new BadRequestException('Valor abaixo do mínimo aceite.');
    }

    // Duplo clique ou pedido repetido: devolve o pagamento pendente em vez de criar outro
    const pending = await this.prisma.payment.findFirst({
      where: {
        userId: user.userId,
        weddingId: dto.weddingId,
        planId: plan.id,
        method: dto.method,
        status: 'PENDING',
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (pending) {
      return this.present(pending);
    }

    const frontend = this.config.get('FRONTEND_URL') || 'http://localhost:3000';
    const description = `Te Convidei - Plano ${plan.name}`;

    const transaction = await this.eterim.createTransaction({
      method: dto.method,
      amount: amountKz,
      description,
      customer: { phone: dto.phone },
      successUrl: `${frontend}/dashboard/plano?pagamento=sucesso`,
      failureUrl: `${frontend}/dashboard/plano?pagamento=falhou`,
      metadata: { wedding_id: dto.weddingId, plan_code: plan.code, user_id: user.userId },
    });

    // Guarda logo o id da transação: é ele que liga o webhook a este pagamento
    try {
      const payment = await this.prisma.payment.create({
        data: {
          userId: user.userId,
          weddingId: dto.weddingId,
          planId: plan.id,
          transactionId: transaction.id,
          method: dto.method,
          status: 'PENDING',
          amountKz,
          description,
          paymentUrl: transaction.paymentUrl,
          referenceEntity: transaction.referenceEntity,
          referenceNumber: transaction.referenceNumber,
          customerPhone: dto.phone,
          simulated: this.eterim.simulate,
          expiresAt: transaction.expiresAt ? new Date(transaction.expiresAt) : null,
        },
      });

      // Em simulação, a página de pagamento é do próprio frontend e identifica-se pelo id do pagamento
      if (this.eterim.simulate) {
        const simulated = await this.prisma.payment.update({
          where: { id: payment.id },
          data: { paymentUrl: `${frontend}/checkout/simulado/${payment.id}` },
        });
        return this.present(simulated);
      }

      return this.present(payment);
    } catch (error) {
      this.logger.error(
        `Transação ${transaction.id} criada na Eterim mas não guardada: ${(error as Error).message}`,
      );
      throw error;
    }
  }

  /** Estado de um pagamento. Se ainda estiver pendente, confirma diretamente na Eterim. */
  async getStatus(user: CurrentUserData, paymentId: string) {
    let payment = await this.findOwned(user, paymentId);

    if (payment.status === 'PENDING' && !payment.simulated && this.eterim.configured) {
      try {
        const remote = await this.eterim.getTransaction(payment.transactionId);
        await this.applyStatus(payment.transactionId, STATUS_FROM_ETERIM[remote.status], remote.amountKz);
        payment = await this.findOwned(user, paymentId);
      } catch (error) {
        // Se a consulta falhar, devolve o último estado conhecido; o webhook acabará por chegar
        this.logger.warn(`Não foi possível confirmar ${payment.transactionId}: ${(error as Error).message}`);
      }
    }

    return this.present(payment);
  }

  /** Webhook da Eterim. A assinatura é sempre validada sobre o corpo cru. */
  async handleWebhook(rawBody: Buffer | undefined, signature: string | undefined) {
    this.verifySignature(rawBody, signature);

    let event: EterimWebhookEvent;
    try {
      event = JSON.parse(rawBody!.toString('utf8'));
    } catch {
      throw new BadRequestException('Corpo inválido');
    }

    const status = STATUS_FROM_EVENT[event.event];
    if (!status || !event.transaction_id) {
      // Evento que não nos interessa: confirma para a Eterim não repetir
      return { received: true };
    }

    await this.applyStatus(event.transaction_id, status, event.amount, event.paid_at);
    return { received: true };
  }

  /** Só em desenvolvimento: força o resultado de um pagamento simulado, pelo mesmo caminho do webhook. */
  async simulateOutcome(user: CurrentUserData, paymentId: string, outcome: 'paid' | 'failed' | 'cancelled' | 'expired') {
    const payment = await this.findOwned(user, paymentId);
    if (!payment.simulated || !this.eterim.simulate) {
      throw new ForbiddenException('Só é possível simular pagamentos em modo de simulação.');
    }

    await this.applyStatus(payment.transactionId, STATUS_FROM_ETERIM[outcome], payment.amountKz);
    return this.present(await this.findOwned(user, paymentId));
  }

  /**
   * Aplica um estado a um pagamento. Idempotente: o mesmo evento pode chegar várias vezes.
   * - PAID só é aplicado uma vez e só se o valor bater certo.
   * - Um pagamento PAID nunca recua. Um EXPIRED pode passar a PAID (o gateway pode confirmar mais tarde).
   */
  async applyStatus(transactionId: string, status: PaymentStatus, amount?: number, paidAt?: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { transactionId },
      include: { plan: true },
    });

    if (!payment) {
      this.logger.warn(`Evento para transação desconhecida: ${transactionId}`);
      return { applied: false, reason: 'unknown_transaction' };
    }

    if (status === 'PENDING') {
      return { applied: false, reason: 'still_pending' };
    }

    if (status !== 'PAID') {
      const result = await this.prisma.payment.updateMany({
        where: { id: payment.id, status: 'PENDING' },
        data: { status },
      });
      return { applied: result.count > 0 };
    }

    if (amount !== undefined && amount !== payment.amountKz) {
      this.logger.error(
        `Valor inesperado na transação ${transactionId}: recebido ${amount}, esperado ${payment.amountKz}. Plano não ativado.`,
      );
      return { applied: false, reason: 'amount_mismatch' };
    }

    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.payment.updateMany({
        where: { id: payment.id, status: { not: 'PAID' } },
        data: { status: 'PAID', paidAt: paidAt ? new Date(paidAt) : new Date() },
      });

      if (claimed.count === 0) {
        return { applied: false, reason: 'already_paid' };
      }

      if (payment.weddingId) {
        const wedding = await tx.wedding.findUnique({
          where: { id: payment.weddingId },
          select: { plan: { select: { priceKz: true } } },
        });

        // Nunca baixa o plano de um evento que entretanto subiu para um superior
        if (!wedding?.plan || wedding.plan.priceKz < payment.plan.priceKz) {
          await tx.wedding.update({
            where: { id: payment.weddingId },
            data: { planId: payment.planId, planActivatedAt: new Date() },
          });
        }
      }

      this.logger.log(`Pagamento ${payment.id} confirmado: plano ${payment.plan.code}`);
      return { applied: true };
    });
  }

  private verifySignature(rawBody: Buffer | undefined, signature: string | undefined) {
    const secret = this.config.get<string>('ETERIM_WEBHOOK_SECRET');
    if (!secret) {
      throw new ServiceUnavailableException('Webhook não configurado');
    }
    if (!rawBody || !signature) {
      throw new UnauthorizedException('Assinatura em falta');
    }

    const expected = 'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');
    const received = Buffer.from(signature);
    const wanted = Buffer.from(expected);

    if (received.length !== wanted.length || !timingSafeEqual(received, wanted)) {
      throw new UnauthorizedException('Assinatura inválida');
    }
  }

  private async findOwned(user: CurrentUserData, paymentId: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new NotFoundException('Pagamento não encontrado');
    if (payment.userId !== user.userId && user.role !== 'ADMIN') {
      throw new ForbiddenException('Sem permissão para ver este pagamento');
    }
    return payment;
  }

  private present(payment: {
    id: string;
    status: PaymentStatus;
    method: string;
    amountKz: number;
    paymentUrl: string | null;
    referenceEntity: string | null;
    referenceNumber: string | null;
    expiresAt: Date | null;
    paidAt: Date | null;
    simulated: boolean;
  }) {
    return {
      id: payment.id,
      status: payment.status,
      method: payment.method,
      amountKz: payment.amountKz,
      paymentUrl: payment.paymentUrl,
      referenceEntity: payment.referenceEntity,
      referenceNumber: payment.referenceNumber,
      expiresAt: payment.expiresAt,
      paidAt: payment.paidAt,
      simulated: payment.simulated,
    };
  }
}
