import { Module } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { WeddingController } from './interfaces/controllers/wedding.controller';
import { WeddingDebugController } from './interfaces/controllers/wedding-debug.controller';
import { WeddingService } from './application/services/wedding.service';

@Module({
  controllers: [WeddingController, WeddingDebugController],
  providers: [WeddingService, PrismaService],
  exports: [WeddingService],
})
export class WeddingModule {}

