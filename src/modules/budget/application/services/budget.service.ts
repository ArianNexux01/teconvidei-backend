import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { CreateBudgetItemDto, UpdateBudgetItemDto } from '../dtos/budget.dto';

@Injectable()
export class BudgetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async create(user: CurrentUserData, dto: CreateBudgetItemDto) {
    await this.access.assertWeddingAccess(user, dto.weddingId);

    return this.prisma.budgetItem.create({
      data: dto,
    });
  }

  async findByWedding(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);

    return this.prisma.budgetItem.findMany({
      where: { weddingId },
      orderBy: { category: 'asc' },
    });
  }

  async update(user: CurrentUserData, id: string, dto: UpdateBudgetItemDto) {
    await this.access.assertBudgetItemAccess(user, id);

    return this.prisma.budgetItem.update({
      where: { id },
      data: dto,
    });
  }

  async delete(user: CurrentUserData, id: string) {
    await this.access.assertBudgetItemAccess(user, id);
    return this.prisma.budgetItem.delete({ where: { id } });
  }

  async getSummary(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);

    const items = await this.prisma.budgetItem.findMany({
      where: { weddingId },
    });

    const totalEstimated = items.reduce((sum, item) => sum + item.estimatedCost, 0);
    const totalActual = items.reduce((sum, item) => sum + item.actualCost, 0);
    const totalPaid = items.reduce((sum, item) => sum + item.paid, 0);
    const remaining = totalActual - totalPaid;

    const byCategory = items.reduce((acc, item) => {
      if (!acc[item.category]) {
        acc[item.category] = { estimated: 0, actual: 0, paid: 0 };
      }
      acc[item.category].estimated += item.estimatedCost;
      acc[item.category].actual += item.actualCost;
      acc[item.category].paid += item.paid;
      return acc;
    }, {} as Record<string, any>);

    return {
      totalEstimated,
      totalActual,
      totalPaid,
      remaining,
      byCategory,
      items: items.length,
    };
  }
}
