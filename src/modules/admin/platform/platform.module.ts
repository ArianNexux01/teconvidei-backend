import { Module } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { PlatformController } from './interfaces/controllers/platform.controller';
import { PlatformStatsService } from './application/services/platform-stats.service';

@Module({
  controllers: [PlatformController],
  providers: [PlatformStatsService, PrismaService],
})
export class PlatformModule {}
