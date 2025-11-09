import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { GalleryService, UploadPhotoDto } from '../../application/services/gallery.service';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';

@ApiTags('gallery')
@Controller('gallery')
export class GalleryController {
  constructor(private readonly galleryService: GalleryService) {}

  @Public()
  @Post('upload')
  @ApiOperation({ summary: 'Upload de foto (público)' })
  async upload(@Body() dto: UploadPhotoDto) {
    return this.galleryService.upload(dto);
  }

  @Get()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar fotos' })
  async findByWedding(
    @Query('weddingId') weddingId: string,
    @Query('status') status?: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED',
  ) {
    return this.galleryService.findByWedding(weddingId, status);
  }

  @Put(':id/approve')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Aprovar foto' })
  async approve(@Param('id') id: string) {
    return this.galleryService.approve(id);
  }

  @Put(':id/reject')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Rejeitar foto' })
  async reject(@Param('id') id: string) {
    return this.galleryService.reject(id);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remover foto' })
  async delete(@Param('id') id: string) {
    return this.galleryService.delete(id);
  }
}

