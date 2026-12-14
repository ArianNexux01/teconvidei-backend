import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrintOrderKind, PrintOrderStatus } from '@prisma/client';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { PaymentService } from '@modules/billing/application/services/payment.service';
import { PricingService } from '@modules/billing/application/services/pricing.service';
import { EntitlementsService } from '@modules/billing/application/services/entitlements.service';
import { InvitationService } from '@modules/invitations/application/services/invitation.service';
import { VoiceBookService } from '@modules/voice-book/application/voice-book.service';
import { CreateVoiceBookOrderDto } from '@modules/voice-book/application/voice-book.dto';
import { CreatePrintOrderDto, PrintOrderCheckoutDto, UpdatePrintOrderStatusDto } from './print-order.dto';

/** Para onde a produção pode levar uma encomenda, a partir de cada estado. */
const ADMIN_TRANSITIONS: Record<PrintOrderStatus, PrintOrderStatus[]> = {
  PENDING_PAYMENT: ['CANCELLED'],
  PAID: ['IN_PRODUCTION', 'READY', 'CANCELLED'],
  IN_PRODUCTION: ['READY', 'CANCELLED'],
  READY: ['DELIVERED', 'IN_PRODUCTION', 'CANCELLED'],
  DELIVERED: ['READY'],
  CANCELLED: [],
};

const PAYMENT_SELECT = {
  id: true,
  status: true,
  method: true,
  amountKz: true,
  referenceEntity: true,
  referenceNumber: true,
  expiresAt: true,
  paidAt: true,
  createdAt: true,
} as const;

@Injectable()
export class PrintOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly payments: PaymentService,
    private readonly invitations: InvitationService,
    private readonly prices: PricingService,
    private readonly entitlements: EntitlementsService,
    private readonly voiceBook: VoiceBookService,
  ) {}

  /** Preços definidos pelo admin: convite impresso avulso e exemplar do livro de vozes. */
  async pricing() {
    const { printedInvitePriceKz, voiceBookPriceKz } = await this.prices.get();
    return { unitPriceKz: printedInvitePriceKz, voiceBookPriceKz };
  }

  /**
   * Encomenda do livro de vozes impresso. O conteúdo é fixado na produção (as mensagens incluídas
   * no momento de imprimir); aqui só se confirma que há mensagens.
   */
  async createVoiceBook(user: CurrentUserData, dto: CreateVoiceBookOrderDto) {
    await this.access.assertWeddingAccess(user, dto.weddingId);
    if (dto.deliveryMethod === 'DELIVERY' && !dto.deliveryAddress) {
      throw new BadRequestException('Indique a morada de entrega.');
    }
    if ((await this.voiceBook.countForBook(dto.weddingId)) === 0) {
      throw new BadRequestException('Ainda não há mensagens para o livro.');
    }

    const { voiceBookPriceKz: unitPriceKz } = await this.prices.get();
    return this.prisma.printOrder.create({
      data: {
        kind: 'VOICE_BOOK',
        weddingId: dto.weddingId,
        userId: user.userId,
        guestIds: [],
        quantity: dto.copies,
        unitPriceKz,
        creditsUsed: 0,
        totalKz: dto.copies * unitPriceKz,
        status: 'PENDING_PAYMENT',
        template: 'voice-book',
        deliveryMethod: dto.deliveryMethod,
        recipientName: dto.recipientName,
        recipientPhone: dto.recipientPhone,
        deliveryAddress: dto.deliveryMethod === 'DELIVERY' ? dto.deliveryAddress : null,
        notes: dto.notes || null,
      },
    });
  }

  /** Convites impressos que o pacote do evento ainda cobre. */
  async credits(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);
    const { limits, usage } = await this.entitlements.getForWedding(weddingId);
    return {
      included: limits.includedPrints,
      used: usage.printsUsed,
      available: Math.max(limits.includedPrints - usage.printsUsed, 0),
    };
  }

  async create(user: CurrentUserData, dto: CreatePrintOrderDto) {
    await this.access.assertWeddingAccess(user, dto.weddingId);

    if (dto.deliveryMethod === 'DELIVERY' && !dto.deliveryAddress) {
      throw new BadRequestException('Indique a morada de entrega.');
    }

    const guests = await this.prisma.guest.findMany({
      where: { weddingId: dto.weddingId, id: { in: dto.guestIds } },
      select: { id: true },
    });
    if (guests.length !== dto.guestIds.length) {
      throw new BadRequestException('Há convidados que não pertencem a este evento.');
    }

    const wedding = await this.prisma.wedding.findUnique({
      where: { id: dto.weddingId },
      select: { invitationTemplate: true },
    });

    const { printedInvitePriceKz: unitPriceKz } = await this.prices.get();
    const quantity = dto.guestIds.length;

    // Os convites incluídos no pacote gastam-se primeiro; só os restantes se pagam. A transação
    // serializável impede que duas encomendas ao mesmo tempo usem os mesmos convites do pacote.
    return this.prisma.$transaction(
      async (tx) => {
        const available = await this.entitlements.printCreditsAvailable(dto.weddingId, tx);
        const creditsUsed = Math.min(available, quantity);
        const totalKz = (quantity - creditsUsed) * unitPriceKz;
        const fullyCovered = totalKz === 0;

        return tx.printOrder.create({
          data: {
            weddingId: dto.weddingId,
            userId: user.userId,
            guestIds: dto.guestIds,
            quantity,
            unitPriceKz,
            creditsUsed,
            totalKz,
            // Tudo coberto pelo pacote: não há nada a pagar e vai logo para a produção
            status: fullyCovered ? 'PAID' : 'PENDING_PAYMENT',
            paidAt: fullyCovered ? new Date() : null,
            template: wedding?.invitationTemplate || 'romantic',
            deliveryMethod: dto.deliveryMethod,
            recipientName: dto.recipientName,
            recipientPhone: dto.recipientPhone,
            deliveryAddress: dto.deliveryMethod === 'DELIVERY' ? dto.deliveryAddress : null,
            notes: dto.notes || null,
          },
        });
      },
      { isolationLevel: 'Serializable' },
    );
  }

  async listForWedding(user: CurrentUserData, weddingId: string, kind: PrintOrderKind = 'INVITATIONS') {
    await this.access.assertWeddingAccess(user, weddingId);
    return this.prisma.printOrder.findMany({
      where: { weddingId, kind },
      orderBy: { createdAt: 'desc' },
      include: { payments: { select: PAYMENT_SELECT, orderBy: { createdAt: 'desc' }, take: 1 } },
    });
  }

  async checkout(user: CurrentUserData, orderId: string, dto: PrintOrderCheckoutDto) {
    return this.payments.checkoutPrintOrder(user, orderId, dto.method, dto.phone);
  }

  /** O cliente só cancela enquanto não pagou. */
  async cancel(user: CurrentUserData, orderId: string) {
    const order = await this.findOrFail(orderId);
    await this.access.assertWeddingAccess(user, order.weddingId);

    const result = await this.prisma.printOrder.updateMany({
      where: { id: orderId, status: 'PENDING_PAYMENT' },
      data: { status: 'CANCELLED' },
    });
    if (result.count === 0) {
      throw new ConflictException('A encomenda já foi paga. Fale connosco para a alterar.');
    }
    return this.findOrFail(orderId);
  }

  // ---------- Administração ----------

  async listAll(status?: PrintOrderStatus) {
    return this.prisma.printOrder.findMany({
      where: status ? { status } : undefined,
      orderBy: [{ paidAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
      include: {
        wedding: { select: { id: true, coupleName1: true, coupleName2: true, weddingDate: true } },
        user: { select: { id: true, name: true, email: true, phone: true } },
        payments: { select: PAYMENT_SELECT, orderBy: { createdAt: 'desc' }, take: 1 },
      },
      take: 500,
    });
  }

  async updateStatus(orderId: string, dto: UpdatePrintOrderStatusDto) {
    const order = await this.findOrFail(orderId);

    if (order.status !== dto.status && !ADMIN_TRANSITIONS[order.status].includes(dto.status)) {
      throw new BadRequestException(
        order.status === 'PENDING_PAYMENT'
          ? 'A encomenda ainda não foi paga.'
          : 'Não é possível passar a encomenda para esse estado.',
      );
    }

    return this.prisma.printOrder.update({
      where: { id: orderId },
      data: {
        status: dto.status,
        adminNote: dto.adminNote ?? order.adminNote,
        deliveredAt: dto.status === 'DELIVERED' ? new Date() : dto.status === order.status ? order.deliveredAt : null,
      },
    });
  }

  /** PDF pronto a imprimir: um convite personalizado por página. */
  async printFile(orderId: string) {
    const order = await this.findOrFail(orderId);
    if (order.status === 'PENDING_PAYMENT' || order.status === 'CANCELLED') {
      throw new BadRequestException('Só se imprimem encomendas pagas.');
    }
    if (order.kind === 'VOICE_BOOK') {
      const buffer = await this.voiceBook.renderBook(order.weddingId, false);
      return { buffer, filename: `livro-de-vozes-${order.id}.pdf` };
    }
    const buffer = await this.invitations.renderPrintBatch(order.weddingId, order.guestIds);
    return { buffer, filename: `convites-${order.id}.pdf` };
  }

  private async findOrFail(orderId: string) {
    const order = await this.prisma.printOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Encomenda não encontrada');
    return order;
  }
}
