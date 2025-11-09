import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';

export interface CreateGiftDto {
  weddingId: string;
  type: 'PHYSICAL_ITEM' | 'CASH_FUND' | 'EXPERIENCE';
  name: string;
  description?: string;
  price?: number;
  imageUrl?: string;
  storeUrl?: string;
  isFund?: boolean;
  fundGoal?: number;
}

@Injectable()
export class GiftService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateGiftDto) {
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

  async findByWedding(weddingId: string) {
    return this.prisma.gift.findMany({
      where: { weddingId },
      include: {
        transactions: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  async markAsPurchased(id: string, purchasedBy: string) {
    return this.prisma.gift.update({
      where: { id },
      data: {
        status: 'PURCHASED',
        purchasedBy,
        purchasedAt: new Date(),
      },
    });
  }

  async contributeToFund(giftId: string, guestName: string, guestEmail: string, amount: number) {
    const gift = await this.prisma.gift.findUnique({ where: { id: giftId } });
    if (!gift || !gift.isFund) {
      throw new Error('Este presente não é um fundo de contribuição');
    }

    const transaction = await this.prisma.giftTransaction.create({
      data: {
        giftId,
        guestName,
        guestEmail,
        amount,
        currency: 'BRL',
      },
    });

    await this.prisma.gift.update({
      where: { id: giftId },
      data: {
        fundRaised: { increment: amount },
      },
    });

    return transaction;
  }

  async delete(id: string) {
    return this.prisma.gift.delete({ where: { id } });
  }
}

