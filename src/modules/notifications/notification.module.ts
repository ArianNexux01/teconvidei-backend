import { Module } from '@nestjs/common';
import { NotificationService } from './application/services/notification.service';

@Module({
  providers: [NotificationService],
  exports: [NotificationService],
})
export class NotificationModule {}

