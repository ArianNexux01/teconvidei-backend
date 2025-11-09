import { Module } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { GiftController } from './interfaces/controllers/gift.controller';
import { GiftService } from './application/services/gift.service';

@Module({
  controllers: [GiftController],
  providers: [GiftService, PrismaService],
  exports: [GiftService],
})
export class GiftModule {}

