import { Module } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { BudgetController } from './interfaces/controllers/budget.controller';
import { BudgetService } from './application/services/budget.service';

@Module({
  controllers: [BudgetController],
  providers: [BudgetService, PrismaService],
  exports: [BudgetService],
})
export class BudgetModule {}

