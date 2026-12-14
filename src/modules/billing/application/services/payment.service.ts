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
import { PaymentStatus, Plan } from '@prisma/client';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { CheckoutDto, CustomCheckoutDto } from '../dtos/billing.dto';
import { PlanLimits, coverageProblem, customPhotos, customPlanCode, customPlanFeatures, customPriceKz } from '../pricing';
import { PlanService } from './plan.service';
import { PricingService } from './pricing.service';
import { EterimClient, EterimMethod, EterimStatus } from './eterim.client';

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
    private readonly pricing: PricingService,
  ) {}

  /** Cria o pagamento do plano escolhido e devolve o link (ou a referência) para o cliente pagar. */
  async checkout(user: CurrentUserData, dto: CheckoutDto) {
    await this.access.assertWeddingAccess(user, dto.weddingId);

    const plan = await this.plans.findActiveByCode(dto.planCode);
    if (!plan || plan.priceKz <= 0) {
      throw new BadRequestException('Plano inválido.');
    }
    return this.checkoutPlan(user, dto.weddingId, plan, dto.method, dto.phone);
  }

  /**
   * Pacote montado pelo cliente: convidados digitais e convites impressos à escolha. O preço é sempre
   * calculado aqui, com os valores que o admin definiu; o cliente só escolhe as quantidades.
   */
  async checkoutCustom(user: CurrentUserData, dto: CustomCheckoutDto) {
    await this.access.assertWeddingAccess(user, dto.weddingId);

    const pricing = await this.pricing.get();
    if (!pricing.customEnabled) {
      throw new BadRequestException('O pacote personalizado não está disponível de momento.');
    }
    if (dto.guests < pricing.customMinGuests || dto.guests > pricing.customMaxGuests) {
      throw new BadRequestException(
        `Escolha entre ${pricing.customMinGuests} e ${pricing.customMaxGuests} convidados.`,
      );
    }
    if (dto.prints > pricing.customMaxPrints) {
      throw new BadRequestException(`O pacote inclui no máximo ${pricing.customMaxPrints} convites impressos.`);
    }

    const current = await this.currentLimits(dto.weddingId);
    const maxPhotos = customPhotos(pricing, current);
    const priceKz = customPriceKz(pricing, dto.guests, dto.prints);
    const code = customPlanCode(dto.guests, dto.prints, maxPhotos, priceKz);

    // O mesmo pacote (mesmas quantidades e preço) é reaproveitado, e um pagamento pendente também
    const plan = await this.prisma.plan.upsert({
      where: { code },
      update: {},
      create: {
        code,
        name: 'Personalizado',
        description: `${dto.guests} convidados digitais e ${dto.prints} convites impressos.`,
        priceKz,
        maxGuests: dto.guests,
        maxPhotos,
        includedPrints: dto.prints,
        features: customPlanFeatures(dto.guests, dto.prints, maxPhotos),
        isActive: false,
        isCustom: true,
        sortOrder: 1000,
      },
    });

    return this.checkoutPlan(user, dto.weddingId, plan, dto.method, dto.phone);
  }

  /** Limites que o evento tem hoje (plano pago ou gratuito). */
  private async currentLimits(weddingId: string): Promise<PlanLimits> {
    const wedding = await this.prisma.wedding.findUnique({
      where: { id: weddingId },
      select: { plan: true },
    });
    return wedding?.plan ?? (await this.plans.getFreePlan());
  }

  /** Troca de pacote: só para um mais caro, que não tire nada ao evento, pagando a diferença. */
  private async checkoutPlan(
    user: CurrentUserData,
    weddingId: string,
    plan: Plan,
    method: EterimMethod,
    phone: string,
  ) {
    if (!this.eterim.available) {
      throw new ServiceUnavailableException('Os pagamentos ainda não estão disponíveis.');
    }

    const wedding = await this.prisma.wedding.findUnique({ where: { id: weddingId }, select: { planId: true } });
    if (wedding?.planId === plan.id) {
      throw new ConflictException('Este evento já tem este pacote.');
    }
    const current = await this.currentLimits(weddingId);
    if (current.priceKz >= plan.priceKz) {
      throw new ConflictException('Este evento já tem este plano ou um superior.');
    }
    const problem = coverageProblem(plan, current);
    if (problem) {
      throw new ConflictException(`${problem} Monte um pacote personalizado com o que precisa.`);
    }
    const guests = await this.prisma.guest.count({ where: { weddingId } });
    if (plan.maxGuests !== null && guests > plan.maxGuests) {
      throw new ConflictException(`O evento já tem ${guests} convidados; este pacote permite ${plan.maxGuests}.`);
    }

    // Upgrade: só paga a diferença para o plano anterior
    const amountKz = plan.priceKz - current.priceKz;
    if (amountKz < MIN_AMOUNT_KZ) {
      throw new BadRequestException('Valor abaixo do mínimo aceite.');
    }

    // Duplo clique ou pedido repetido: devolve o pagamento pendente em vez de criar outro
    const pending = await this.prisma.payment.findFirst({
      where: {
        userId: user.userId,
        weddingId,
        planId: plan.id,
        method,
        status: 'PENDING',
        amountKz,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (pending) {
      return this.present(pending);
    }

    return this.startTransaction({
      userId: user.userId,
      weddingId,
      method,
      phone,
      amountKz,
      description: plan.isCustom
        ? `Te Convidei - Pacote personalizado (${plan.maxGuests} convidados, ${plan.includedPrints} impressos)`
        : `Te Convidei - Plano ${plan.name}`,
      returnPath: '/dashboard/plano',
      link: { planId: plan.id },
      metadata: { kind: 'plan', wedding_id: weddingId, plan_code: plan.code, user_id: user.userId },
    });
  }

  /** Pagamento de uma encomenda de convites impressos. O valor vem sempre da encomenda, nunca do cliente. */
  async checkoutPrintOrder(user: CurrentUserData, orderId: string, method: EterimMethod, phone: string) {
    const order = await this.prisma.printOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Encomenda não encontrada');
    await this.access.assertWeddingAccess(user, order.weddingId);

    if (order.status !== 'PENDING_PAYMENT') {
      throw new ConflictException('Esta encomenda já não está à espera de pagamento.');
    }
    if (!this.eterim.available) {
      throw new ServiceUnavailableException('Os pagamentos ainda não estão disponíveis.');
    }
    if (order.totalKz < MIN_AMOUNT_KZ) {
      throw new BadRequestException('Valor abaixo do mínimo aceite.');
    }

    const pending = await this.prisma.payment.findFirst({
      where: { printOrderId: order.id, method, status: 'PENDING', expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (pending) {
      return this.present(pending);
    }

    return this.startTransaction({
      userId: user.userId,
      weddingId: order.weddingId,
      method,
      phone,
      amountKz: order.totalKz,
      description:
        order.kind === 'VOICE_BOOK'
          ? `Te Convidei - livro de vozes (${order.quantity} ${order.quantity === 1 ? 'exemplar' : 'exemplares'})`
          : `Te Convidei - ${order.quantity} ${order.quantity === 1 ? 'convite impresso' : 'convites impressos'}`,
      returnPath: order.kind === 'VOICE_BOOK' ? '/dashboard/livro-de-vozes' : '/dashboard/convites-impressos',
      link: { printOrderId: order.id },
      metadata: { kind: 'print_order', wedding_id: order.weddingId, print_order_id: order.id, user_id: user.userId },
    });
  }

  /** Cria a transação na Eterim e guarda o pagamento ligado ao plano ou à encomenda. */
  private async startTransaction(input: {
    userId: string;
    weddingId: string;
    method: EterimMethod;
    phone: string;
    amountKz: number;
    description: string;
    returnPath: string;
    link: { planId: string } | { printOrderId: string };
    metadata: Record<string, unknown>;
  }) {
    const frontend = this.config.get('FRONTEND_URL') || 'http://localhost:3000';
    const { amountKz, description } = input;

    const transaction = await this.eterim.createTransaction({
      method: input.method,
      amount: amountKz,
      description,
      customer: { phone: input.phone },
      successUrl: `${frontend}${input.returnPath}?pagamento=sucesso`,
      failureUrl: `${frontend}${input.returnPath}?pagamento=falhou`,
      metadata: input.metadata,
    });

    // Guarda logo o id da transação: é ele que liga o webhook a este pagamento
    try {
      const payment = await this.prisma.payment.create({
        data: {
          userId: input.userId,
          weddingId: input.weddingId,
          ...input.link,
          transactionId: transaction.id,
          method: input.method,
          status: 'PENDING',
          amountKz,
          description,
          paymentUrl: transaction.paymentUrl,
          referenceEntity: transaction.referenceEntity,
          referenceNumber: transaction.referenceNumber,
          customerPhone: input.phone,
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
      include: { plan: true, printOrder: true },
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

      // Encomenda de convites impressos: passa para a fila da produção
      if (payment.printOrderId) {
        await tx.printOrder.updateMany({
          where: { id: payment.printOrderId, status: { in: ['PENDING_PAYMENT', 'CANCELLED'] } },
          data: { status: 'PAID', paidAt: new Date() },
        });
        this.logger.log(`Pagamento ${payment.id} confirmado: encomenda de convites ${payment.printOrderId}`);
        return { applied: true };
      }

      if (!payment.plan) {
        this.logger.error(`Pagamento ${payment.id} pago sem plano nem encomenda associados`);
        return { applied: true };
      }
      const plan = payment.plan;

      if (payment.weddingId) {
        const wedding = await tx.wedding.findUnique({
          where: { id: payment.weddingId },
          select: { plan: { select: { priceKz: true } } },
        });

        // Nunca baixa o plano de um evento que entretanto subiu para um superior
        if (!wedding?.plan || wedding.plan.priceKz < plan.priceKz) {
          await tx.wedding.update({
            where: { id: payment.weddingId },
            data: { planId: payment.planId, planActivatedAt: new Date() },
          });
        }
      }

      this.logger.log(`Pagamento ${payment.id} confirmado: plano ${plan.code}`);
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
    printOrderId?: string | null;
  }) {
    return {
      id: payment.id,
      // Diz ao frontend para onde voltar depois de pagar
      kind: payment.printOrderId ? ('print_order' as const) : ('plan' as const),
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
