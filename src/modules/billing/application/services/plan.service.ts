import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { DEFAULT_PLANS, FREE_PLAN_CODE } from '../default-plans';

@Injectable()
export class PlanService implements OnModuleInit {
  private readonly logger = new Logger(PlanService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Garante que existem os planos iniciais: cria os que faltam (pelo código) e nunca sobrescreve
   * edições do admin. Um plano que o admin desativou continua a existir e por isso não volta.
   */
  async onModuleInit() {
    try {
      const existing = new Set((await this.prisma.plan.findMany({ select: { code: true } })).map((p) => p.code));
      const missing = DEFAULT_PLANS.filter((p) => !existing.has(p.code));
      if (missing.length) {
        await this.prisma.plan.createMany({ data: missing, skipDuplicates: true });
        this.logger.log(`Planos iniciais criados: ${missing.map((p) => p.code).join(', ')}`);
      }
    } catch (error) {
      this.logger.error(`Não foi possível garantir os planos iniciais: ${(error as Error).message}`);
    }
  }

  listActive() {
    return this.prisma.plan.findMany({
      where: { isActive: true, isCustom: false },
      orderBy: { sortOrder: 'asc' },
      select: {
        code: true,
        name: true,
        description: true,
        priceKz: true,
        maxGuests: true,
        maxPhotos: true,
        includedPrints: true,
        features: true,
      },
    });
  }

  findActiveByCode(code: string) {
    return this.prisma.plan.findFirst({ where: { code, isActive: true, isCustom: false } });
  }

  // ---------- Administração ----------

  /** Todos os planos do catálogo (ativos e desativados), sem os pacotes personalizados dos clientes. */
  async listForAdmin() {
    const plans = await this.prisma.plan.findMany({
      where: { isCustom: false },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: { _count: { select: { weddings: true } } },
    });
    return plans.map(({ _count, ...plan }) => ({ ...plan, events: _count.weddings }));
  }

  async create(data: PlanInput & { code: string }) {
    this.assertValid(data.code, data);
    try {
      return await this.prisma.plan.create({ data: { ...data, isCustom: false } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Já existe um plano com este código.');
      }
      throw error;
    }
  }

  /**
   * Muda um plano do catálogo. O novo preço vale para as compras seguintes: os pagamentos já feitos
   * guardam o valor pago e os eventos mantêm os limites do plano.
   */
  async update(id: string, data: Partial<PlanInput>) {
    const plan = await this.prisma.plan.findUnique({ where: { id } });
    if (!plan || plan.isCustom) throw new NotFoundException('Plano não encontrado');
    this.assertValid(plan.code, { ...plan, ...data });
    return this.prisma.plan.update({ where: { id }, data });
  }

  private assertValid(code: string, plan: PlanInput) {
    if (code === FREE_PLAN_CODE) {
      if (plan.priceKz !== 0) throw new BadRequestException('O plano gratuito não pode ter preço.');
      if (plan.isActive === false) throw new BadRequestException('O plano gratuito não pode ser desativado.');
      if (plan.includedPrints > 0) throw new BadRequestException('O plano gratuito não pode incluir convites impressos.');
      return;
    }
    // Mínimo aceite pela Eterim
    if (plan.priceKz < 100) throw new BadRequestException('Um plano pago custa pelo menos 100 Kz.');
  }

  /** Plano gratuito: o da base de dados, ou os valores por omissão se ainda não existir. */
  async getFreePlan() {
    const plan = await this.prisma.plan.findUnique({ where: { code: FREE_PLAN_CODE } });
    if (plan) return plan;

    const fallback = DEFAULT_PLANS.find((p) => p.code === FREE_PLAN_CODE)!;
    return { id: null, includedPrints: 0, isCustom: false, ...fallback, isActive: true };
  }
}

export interface PlanInput {
  name: string;
  description: string | null;
  priceKz: number;
  maxGuests: number | null;
  maxPhotos: number | null;
  includedPrints: number;
  features: string[];
  isActive: boolean;
  sortOrder: number;
}
