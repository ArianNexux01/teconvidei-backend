import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';

/**
 * Centraliza as verificações de propriedade (ownership).
 * Regra: o utilizador tem de ser o dono do casamento (Wedding.ownerId) ou ADMIN.
 */
@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  private isAdmin(user: CurrentUserData): boolean {
    return user.role === 'ADMIN';
  }

  async assertWeddingAccess(user: CurrentUserData, weddingId: string) {
    if (!weddingId || typeof weddingId !== 'string') {
      throw new BadRequestException('weddingId é obrigatório');
    }

    const wedding = await this.prisma.wedding.findUnique({
      where: { id: weddingId },
      select: { id: true, ownerId: true },
    });

    if (!wedding) {
      throw new NotFoundException('Casamento não encontrado');
    }

    if (wedding.ownerId !== user.userId && !this.isAdmin(user)) {
      throw new ForbiddenException('Sem permissão para aceder a este casamento');
    }

    return wedding;
  }

  /**
   * Para ações públicas de convidados (presentes, galeria, RSVP): o token pessoal
   * do convite identifica o convidado e, por consequência, o casamento.
   */
  async resolveGuestByToken(token: string) {
    if (!token || typeof token !== 'string') {
      throw new ForbiddenException('Token de convite inválido');
    }

    const guest = await this.prisma.guest.findUnique({
      where: { invitationToken: token },
      select: {
        id: true,
        weddingId: true,
        firstName: true,
        lastName: true,
        email: true,
      },
    });

    if (!guest) {
      throw new ForbiddenException('Token de convite inválido');
    }

    return guest;
  }

  async assertGuestAccess(user: CurrentUserData, guestId: string) {
    const guest = await this.prisma.guest.findUnique({
      where: { id: guestId },
      select: { id: true, weddingId: true },
    });
    if (!guest) throw new NotFoundException('Convidado não encontrado');
    await this.assertWeddingAccess(user, guest.weddingId);
    return guest;
  }

  async assertTableAccess(user: CurrentUserData, tableId: string) {
    const table = await this.prisma.table.findUnique({
      where: { id: tableId },
      select: { id: true, weddingId: true },
    });
    if (!table) throw new NotFoundException('Mesa não encontrada');
    await this.assertWeddingAccess(user, table.weddingId);
    return table;
  }

  async assertBudgetItemAccess(user: CurrentUserData, itemId: string) {
    const item = await this.prisma.budgetItem.findUnique({
      where: { id: itemId },
      select: { id: true, weddingId: true },
    });
    if (!item) throw new NotFoundException('Item de orçamento não encontrado');
    await this.assertWeddingAccess(user, item.weddingId);
    return item;
  }

  async assertGiftAccess(user: CurrentUserData, giftId: string) {
    const gift = await this.prisma.gift.findUnique({
      where: { id: giftId },
      select: { id: true, weddingId: true },
    });
    if (!gift) throw new NotFoundException('Presente não encontrado');
    await this.assertWeddingAccess(user, gift.weddingId);
    return gift;
  }

  async assertPhotoAccess(user: CurrentUserData, photoId: string) {
    const photo = await this.prisma.photo.findUnique({
      where: { id: photoId },
      select: { id: true, weddingId: true },
    });
    if (!photo) throw new NotFoundException('Foto não encontrada');
    await this.assertWeddingAccess(user, photo.weddingId);
    return photo;
  }

  async assertInvitationAccess(user: CurrentUserData, invitationId: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { id: invitationId },
      select: { id: true, weddingId: true },
    });
    if (!invitation) throw new NotFoundException('Convite não encontrado');
    await this.assertWeddingAccess(user, invitation.weddingId);
    return invitation;
  }
}
