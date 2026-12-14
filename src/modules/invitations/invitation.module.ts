import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { InvitationController } from './interfaces/controllers/invitation.controller';
import { RsvpController } from './interfaces/controllers/rsvp.controller';
import { DoorController, DoorCodeController, DoorGuard } from './interfaces/controllers/door.controller';
import { DoorService } from './application/services/door.service';
import { InvitationService } from './application/services/invitation.service';
import { InvitationHTMLPDFService } from './application/services/invitation-html-pdf.service';
import { InvitationThemeService } from './application/services/invitation-theme.service';
import { NotificationModule } from '@modules/notifications/notification.module';

@Module({
  imports: [NotificationModule, JwtModule.register({})],
  controllers: [InvitationController, RsvpController, DoorController, DoorCodeController],
  providers: [InvitationService, InvitationHTMLPDFService, InvitationThemeService, DoorService, DoorGuard, PrismaService],
  exports: [InvitationService, InvitationThemeService, InvitationHTMLPDFService],
})
export class InvitationModule {}
