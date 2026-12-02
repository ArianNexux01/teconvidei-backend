import { Module } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { GalleryModule } from '@modules/gallery/gallery.module';
import { PublicEventController } from './interfaces/public-event.controller';
import { PublicEventService } from './application/public-event.service';

@Module({
  imports: [GalleryModule],
  controllers: [PublicEventController],
  providers: [PublicEventService, PrismaService],
})
export class PublicEventModule {}
