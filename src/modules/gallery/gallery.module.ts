import { Module } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { GalleryController } from './interfaces/controllers/gallery.controller';
import { GalleryService } from './application/services/gallery.service';

@Module({
  controllers: [GalleryController],
  providers: [GalleryService, PrismaService],
  exports: [GalleryService],
})
export class GalleryModule {}

