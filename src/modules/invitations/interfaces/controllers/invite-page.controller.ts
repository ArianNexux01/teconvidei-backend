import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';
import { InvitePageService } from '../../application/services/invite-page.service';

/** Página pessoal do convite (o envelope), sem login: o token pessoal do convidado identifica-o. */
@ApiTags('rsvp')
@Public()
@Throttle({ default: { limit: 60, ttl: 60000 } })
@Controller('invite/:token')
export class InvitePageController {
  constructor(private readonly invites: InvitePageService) {}

  @Get()
  @ApiOperation({ summary: 'Dados do convite pessoal: anfitriões, frase, locais e estilo do modelo' })
  async getInvite(@Param('token') token: string) {
    return this.invites.getInvite(token);
  }

  @Get('backdrop')
  @ApiOperation({ summary: 'Arte de fundo do convite escolhido (JPEG, sem texto)' })
  async getBackdrop(@Param('token') token: string, @Res() res: Response) {
    const image = await this.invites.getBackdrop(token);
    if (!image) throw new NotFoundException('Este convite não tem arte');
    // O endereço leva ?v=<versão do modelo>; é pessoal, por isso só o browser do convidado guarda a imagem
    res.set({
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, max-age=86400',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    res.send(image);
  }
}
