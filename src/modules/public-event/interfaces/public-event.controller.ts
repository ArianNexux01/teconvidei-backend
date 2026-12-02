import {
  BadRequestException,
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';
import { GalleryService, MAX_FILES_PER_UPLOAD } from '@modules/gallery/application/services/gallery.service';
import { MAX_UPLOAD_BYTES } from '@modules/gallery/application/services/media-storage.service';
import { GuestPhotoUploadDto } from '@modules/gallery/application/dtos/gallery.dto';
import { PublicEventService } from '../application/public-event.service';

/** Páginas e galeria públicas de um evento, identificadas pelo slug do endereço. */
@ApiTags('public')
@Public()
@Controller('public/events/:slug')
export class PublicEventController {
  constructor(
    private readonly events: PublicEventService,
    private readonly gallery: GalleryService,
  ) {}

  @Get()
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  @ApiOperation({ summary: 'Dados públicos do evento e primeiras fotos aprovadas' })
  async getEvent(@Param('slug') slug: string) {
    return this.events.getEvent(slug);
  }

  @Get('photos')
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  @ApiOperation({ summary: 'Fotos aprovadas, por páginas' })
  async getPhotos(
    @Param('slug') slug: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(24), ParseIntPipe) pageSize: number,
  ) {
    return this.events.getPhotos(slug, page, pageSize);
  }

  // Poucos envios por minuto e por IP: cada ficheiro é reprocessado no servidor
  @Post('photos')
  @Throttle({ default: { limit: 12, ttl: 60000 } })
  @UseInterceptors(
    FilesInterceptor('photos', MAX_FILES_PER_UPLOAD, {
      storage: memoryStorage(),
      limits: { fileSize: MAX_UPLOAD_BYTES, files: MAX_FILES_PER_UPLOAD },
    }),
  )
  @ApiOperation({ summary: 'Enviar fotos (multipart: photos[], code, caption). O código é o do convite.' })
  async upload(
    @Param('slug') slug: string,
    @Body() body: GuestPhotoUploadDto,
    @UploadedFiles() files: Array<{ buffer: Buffer; originalname?: string }>,
  ) {
    if (!files?.length) throw new BadRequestException('Escolha pelo menos uma foto.');
    return this.gallery.uploadForGuest(slug, body.code, files, body.caption);
  }
}
