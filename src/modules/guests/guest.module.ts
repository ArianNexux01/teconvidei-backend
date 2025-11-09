import { Module } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { GuestController } from './interfaces/controllers/guest.controller';
import { GuestService } from './application/services/guest.service';

@Module({
  controllers: [GuestController],
  providers: [GuestService, PrismaService],
  exports: [GuestService],
})
export class GuestModule {}

