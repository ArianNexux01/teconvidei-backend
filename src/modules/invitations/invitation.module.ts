import { Module } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { InvitationController } from './interfaces/controllers/invitation.controller';
import { InvitationDebugController } from './interfaces/controllers/invitation-debug.controller';
import { TestInvitationController } from './interfaces/controllers/test-invitation.controller';
import { InvitationService } from './application/services/invitation.service';
import { InvitationHTMLPDFService } from './application/services/invitation-html-pdf.service';
import { NotificationModule } from '@modules/notifications/notification.module';

@Module({
  imports: [NotificationModule],
  controllers: [InvitationController, InvitationDebugController, TestInvitationController],
  providers: [InvitationService, InvitationHTMLPDFService, PrismaService],
  exports: [InvitationService],
})
export class InvitationModule {}

