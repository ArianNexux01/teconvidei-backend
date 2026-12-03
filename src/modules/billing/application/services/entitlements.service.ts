import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { PlanService } from './plan.service';

type PrismaLike = PrismaService | Prisma.TransactionClient;

export type PlanLimitCode = 'GUESTS' | 'PHOTOS';

/** Limites do plano de cada casamento e verificação de quotas. */
@Injectable()
export class EntitlementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plans: PlanService,
  ) {}

  async getForWedding(weddingId: string) {
    const wedding = await this.prisma.wedding.findUnique({
      where: { id: weddingId },
      select: { plan: true, planActivatedAt: true },
    });

    const plan = wedding?.plan ?? (await this.plans.getFreePlan());

    const [guests, photos, printsUsed] = await Promise.all([
      this.prisma.guest.count({ where: { weddingId } }),
      this.prisma.photo.count({ where: { weddingId, status: { not: 'REJECTED' } } }),
      this.printCreditsUsed(this.prisma, weddingId),
    ]);

    return {
      plan: {
        code: plan.code,
        name: plan.name,
        priceKz: plan.priceKz,
        features: plan.features,
        isCustom: plan.isCustom,
      },
      activatedAt: wedding?.planActivatedAt ?? null,
      limits: { maxGuests: plan.maxGuests, maxPhotos: plan.maxPhotos, includedPrints: plan.includedPrints },
      usage: { guests, photos, printsUsed },
    };
  }

  /** Convites impressos do pacote ainda por usar. Aceita uma transação, para reservar sem corridas. */
  async printCreditsAvailable(weddingId: string, db: PrismaLike = this.prisma): Promise<number> {
    const wedding = await db.wedding.findUnique({
      where: { id: weddingId },
      select: { plan: { select: { includedPrints: true } } },
    });
    const included = wedding?.plan?.includedPrints ?? 0;
    if (included <= 0) return 0;
    return Math.max(included - (await this.printCreditsUsed(db, weddingId)), 0);
  }

  /** Encomendas canceladas devolvem os convites que tinham usado do pacote. */
  private async printCreditsUsed(db: PrismaLike, weddingId: string): Promise<number> {
    const { _sum } = await db.printOrder.aggregate({
      where: { weddingId, status: { not: 'CANCELLED' } },
      _sum: { creditsUsed: true },
    });
    return _sum.creditsUsed ?? 0;
  }

  async assertCanAddGuests(weddingId: string, adding = 1) {
    const { limits, usage, plan } = await this.getForWedding(weddingId);
    this.assertWithin('GUESTS', limits.maxGuests, usage.guests, adding, plan.name, 'convidados');
  }

  async assertCanAddPhoto(weddingId: string) {
    const { limits, usage, plan } = await this.getForWedding(weddingId);
    this.assertWithin('PHOTOS', limits.maxPhotos, usage.photos, 1, plan.name, 'fotos');
  }

  private assertWithin(
    code: PlanLimitCode,
    limit: number | null,
    used: number,
    adding: number,
    planName: string,
    label: string,
  ) {
    if (limit === null || used + adding <= limit) return;

    const remaining = Math.max(limit - used, 0);
    throw new HttpException(
      {
        statusCode: HttpStatus.PAYMENT_REQUIRED,
        error: 'PLAN_LIMIT_REACHED',
        message: `O plano ${planName} permite até ${limit} ${label} (restam ${remaining}). Faça upgrade para continuar.`,
        limit: code,
        max: limit,
        used,
      },
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}
