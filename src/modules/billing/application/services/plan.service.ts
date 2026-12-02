import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { DEFAULT_PLANS, FREE_PLAN_CODE } from '../default-plans';

@Injectable()
export class PlanService implements OnModuleInit {
  private readonly logger = new Logger(PlanService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Garante que existem planos: só cria os iniciais se a tabela estiver vazia, nunca sobrescreve edições. */
  async onModuleInit() {
    try {
      const count = await this.prisma.plan.count();
      if (count === 0) {
        await this.prisma.plan.createMany({ data: DEFAULT_PLANS });
        this.logger.log('Planos iniciais criados');
      }
    } catch (error) {
      this.logger.error(`Não foi possível garantir os planos iniciais: ${(error as Error).message}`);
    }
  }

  listActive() {
    return this.prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
      select: {
        code: true,
        name: true,
        description: true,
        priceKz: true,
        maxGuests: true,
        maxPhotos: true,
        features: true,
      },
    });
  }

  findActiveByCode(code: string) {
    return this.prisma.plan.findFirst({ where: { code, isActive: true } });
  }

  /** Plano gratuito: o da base de dados, ou os valores por omissão se ainda não existir. */
  async getFreePlan() {
    const plan = await this.prisma.plan.findUnique({ where: { code: FREE_PLAN_CODE } });
    if (plan) return plan;

    const fallback = DEFAULT_PLANS.find((p) => p.code === FREE_PLAN_CODE)!;
    return { id: null, ...fallback, isActive: true };
  }
}
