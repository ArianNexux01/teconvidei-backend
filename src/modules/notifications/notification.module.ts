import { Module } from '@nestjs/common';
import { NotificationService } from './application/services/notification.service';
import { AdminAlertService } from './application/services/admin-alert.service';

@Module({
  providers: [NotificationService, AdminAlertService],
  exports: [NotificationService, AdminAlertService],
})
export class NotificationModule {}

