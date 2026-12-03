import { Module } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { InvitationModule } from '@modules/invitations/invitation.module';
import { PrintOrderService } from './application/print-order.service';
import { AdminPrintOrderController, PrintOrderController } from './interfaces/print-order.controller';

/** Convites impressos: encomenda, pagamento (via BillingModule, global) e produção. */
@Module({
  imports: [InvitationModule],
  controllers: [PrintOrderController, AdminPrintOrderController],
  providers: [PrintOrderService, PrismaService],
})
export class PrintOrderModule {}
