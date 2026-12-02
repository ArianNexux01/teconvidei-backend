import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { CreateGiftDto } from '../dtos/gift.dto';

@Injectable()
export class GiftService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async create(user: CurrentUserData, dto: CreateGiftDto) {
    await this.access.assertWeddingAccess(user, dto.weddingId);

    return this.prisma.gift.create({
      data: {
        weddingId: dto.weddingId,
        type: dto.type,
        name: dto.name,
        description: dto.description,
        price: dto.price,
        imageUrl: dto.imageUrl,
        storeUrl: dto.storeUrl,
        isFund: dto.isFund || false,
        fundGoal: dto.fundGoal,
        status: 'AVAILABLE',
      },
    });
  }

  /** Vista do casal: inclui transações (nomes e emails de quem contribuiu). */
  async findByWedding(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);

    return this.prisma.gift.findMany({
      where: { weddingId },
      include: {
        transactions: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  /** Vista pública: sem transações nem dados de quem comprou. */
  async findPublicByWedding(weddingId: string) {
    if (!weddingId) {
      throw new BadRequestException('weddingId é obrigatório');
    }

    return this.prisma.gift.findMany({
      where: { weddingId },
      select: {
        id: true,
        type: true,
        status: true,
        name: true,
        description: true,
        imageUrl: true,
        price: true,
        storeUrl: true,
        isFund: true,
        fundGoal: true,
        fundRaised: true,
      },
    });
  }

  async markAsPurchased(giftId: string, invitationToken: string) {
    const guest = await this.access.resolveGuestByToken(invitationToken);

    const gift = await this.prisma.gift.findUnique({ where: { id: giftId } });
    if (!gift || gift.weddingId !== guest.weddingId) {
      throw new NotFoundException('Presente não encontrado');
    }
    if (gift.isFund) {
      throw new BadRequestException('Fundos de contribuição não se marcam como comprados');
    }

    // Atómico: só passa de AVAILABLE para PURCHASED uma vez
    const result = await this.prisma.gift.updateMany({
      where: { id: giftId, status: 'AVAILABLE' },
      data: {
        status: 'PURCHASED',
        purchasedBy: `${guest.firstName} ${guest.lastName}`,
        purchasedAt: new Date(),
      },
    });

    if (result.count === 0) {
      throw new ConflictException('Este presente já foi reservado ou comprado');
    }

    return { id: giftId, status: 'PURCHASED' };
  }

  async contributeToFund(giftId: string, invitationToken: string, amount: number, message?: string) {
    const guest = await this.access.resolveGuestByToken(invitationToken);

    const gift = await this.prisma.gift.findUnique({ where: { id: giftId } });
    if (!gift || gift.weddingId !== guest.weddingId) {
      throw new NotFoundException('Presente não encontrado');
    }
    if (!gift.isFund) {
      throw new BadRequestException('Este presente não é um fundo de contribuição');
    }

    const [transaction] = await this.prisma.$transaction([
      this.prisma.giftTransaction.create({
        data: {
          giftId,
          guestName: `${guest.firstName} ${guest.lastName}`,
          guestEmail: guest.email,
          amount,
          currency: 'BRL',
          message,
        },
      }),
      this.prisma.gift.update({
        where: { id: giftId },
        data: { fundRaised: { increment: amount } },
      }),
    ]);

    return transaction;
  }

  async delete(user: CurrentUserData, id: string) {
    await this.access.assertGiftAccess(user, id);
    return this.prisma.gift.delete({ where: { id } });
  }
}
