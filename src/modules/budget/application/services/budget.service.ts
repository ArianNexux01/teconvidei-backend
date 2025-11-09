import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';

import { BudgetCategory } from '@prisma/client';

export interface CreateBudgetItemDto {
  weddingId: string;
  category: BudgetCategory;
  name: string;
  description?: string;
  estimatedCost: number;
}

export interface UpdateBudgetItemDto {
  name?: string;
  description?: string;
  estimatedCost?: number;
  actualCost?: number;
  paid?: number;
  isPaid?: boolean;
  paymentDate?: Date;
}

@Injectable()
export class BudgetService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateBudgetItemDto) {
    return this.prisma.budgetItem.create({
      data: dto,
    });
  }

  async findByWedding(weddingId: string) {
    return this.prisma.budgetItem.findMany({
      where: { weddingId },
      orderBy: { category: 'asc' },
    });
  }

  async update(id: string, dto: UpdateBudgetItemDto) {
    return this.prisma.budgetItem.update({
      where: { id },
      data: dto,
    });
  }

  async delete(id: string) {
    return this.prisma.budgetItem.delete({ where: { id } });
  }

  async getSummary(weddingId: string) {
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

