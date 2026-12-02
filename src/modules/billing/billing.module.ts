import { Global, Module } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { BillingController } from './interfaces/controllers/billing.controller';
import { PlanService } from './application/services/plan.service';
import { EntitlementsService } from './application/services/entitlements.service';
import { EterimClient } from './application/services/eterim.client';
import { PaymentService } from './application/services/payment.service';

@Global()
@Module({
  controllers: [BillingController],
  providers: [PlanService, EntitlementsService, EterimClient, PaymentService, PrismaService],
  exports: [EntitlementsService, PlanService],
})
export class BillingModule {}
