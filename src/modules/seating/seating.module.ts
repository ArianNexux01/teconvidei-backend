import { Module } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { SeatingController } from './interfaces/controllers/seating.controller';
import { SeatingService } from './application/services/seating.service';

@Module({
  controllers: [SeatingController],
  providers: [SeatingService, PrismaService],
  exports: [SeatingService],
})
export class SeatingModule {}

