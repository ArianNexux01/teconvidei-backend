import { Controller, Get, Post, Put, Delete, Param, Query, ParseEnumPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { PhotoStatus } from '@prisma/client';
import { GalleryService } from '../../application/services/gallery.service';
import { CurrentUser, CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';

/**
 * Moderação do casal. O envio de fotos pelos convidados faz-se na página pública do evento
 * (POST /public/events/:slug/photos), identificando o convidado pelo código do convite.
 */
@ApiTags('gallery')
@ApiBearerAuth()
@Controller('gallery')
export class GalleryController {
  constructor(private readonly galleryService: GalleryService) {}

  @Get()
  @ApiOperation({ summary: 'Listar fotos' })
  async findByWedding(
    @CurrentUser() user: CurrentUserData,
    @Query('weddingId') weddingId: string,
    @Query('status', new ParseEnumPipe(PhotoStatus, { optional: true })) status?: PhotoStatus,
  ) {
    return this.galleryService.findByWedding(user, weddingId, status);
  }

  @Put('approve-all')
  @ApiOperation({ summary: 'Aprovar todas as fotos pendentes' })
  async approveAll(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string) {
    return this.galleryService.approveAllPending(user, weddingId);
  }

  @Put(':id/approve')
  @ApiOperation({ summary: 'Aprovar foto' })
  async approve(@CurrentUser() user: CurrentUserData, @Param('id') id: string) {
    return this.galleryService.approve(user, id);
  }

  @Put(':id/reject')
  @ApiOperation({ summary: 'Rejeitar foto' })
  async reject(@CurrentUser() user: CurrentUserData, @Param('id') id: string) {
    return this.galleryService.reject(user, id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remover foto' })
  async delete(@CurrentUser() user: CurrentUserData, @Param('id') id: string) {
    return this.galleryService.delete(user, id);
  }
}
