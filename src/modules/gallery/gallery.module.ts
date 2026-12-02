import { Module } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { GalleryController } from './interfaces/controllers/gallery.controller';
import { GalleryService } from './application/services/gallery.service';
import { MediaStorageService } from './application/services/media-storage.service';

@Module({
  controllers: [GalleryController],
  providers: [GalleryService, MediaStorageService, PrismaService],
  exports: [GalleryService, MediaStorageService],
})
export class GalleryModule {}
