import {
  BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Res, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import { CurrentUser, CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';
import { VoiceBookService } from '../application/voice-book.service';
import { MAX_AUDIO_BYTES } from '../application/audio-storage.service';
import { RecordVoiceMessageDto, UpdateVoiceMessageDto, VoiceBookSettingsDto } from '../application/voice-book.dto';

function sendPdf(res: Response, buffer: Buffer, filename: string) {
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Content-Length': buffer.length,
  });
  res.end(buffer);
}

/** Livro de vozes no painel do casal. */
@ApiTags('voice-book')
@ApiBearerAuth()
@Controller('voice-book')
export class VoiceBookController {
  constructor(private readonly voiceBook: VoiceBookService) {}

  @Get()
  @ApiOperation({ summary: 'Mesas com o QR de gravação e mensagens recebidas' })
  overview(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string) {
    return this.voiceBook.overview(user, weddingId);
  }

  @Put('settings')
  @ApiOperation({ summary: 'Abrir ou fechar a gravação de mensagens' })
  settings(@CurrentUser() user: CurrentUserData, @Body() dto: VoiceBookSettingsDto) {
    return this.voiceBook.setOpen(user, dto.weddingId, dto.open);
  }

  @Patch('messages/:id')
  @ApiOperation({ summary: 'Corrigir o texto, escolher a foto ou tirar a mensagem do livro' })
  update(@CurrentUser() user: CurrentUserData, @Param('id') id: string, @Body() dto: UpdateVoiceMessageDto) {
    return this.voiceBook.updateMessage(user, id, dto);
  }

  @Delete('messages/:id')
  @ApiOperation({ summary: 'Apagar uma mensagem (e o áudio)' })
  remove(@CurrentUser() user: CurrentUserData, @Param('id') id: string) {
    return this.voiceBook.deleteMessage(user, id);
  }

  @Post('messages/:id/transcribe')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Voltar a pedir a transcrição automática' })
  transcribe(@CurrentUser() user: CurrentUserData, @Param('id') id: string) {
    return this.voiceBook.retranscribe(user, id);
  }

  @Get('preview.pdf')
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @ApiOperation({ summary: 'Pré-visualização do livro em PDF (com marca de água)' })
  async preview(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string, @Res() res: Response) {
    sendPdf(res, await this.voiceBook.previewBook(user, weddingId), 'livro-de-vozes-previsualizacao.pdf');
  }

  @Get('qr-cards.pdf')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Cartões com o QR de cada mesa, para imprimir' })
  async qrCards(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string, @Res() res: Response) {
    sendPdf(res, await this.voiceBook.qrCards(user, weddingId), 'cartoes-livro-de-vozes.pdf');
  }
}

/** Gravação pelos convidados (QR da mesa) e audição pelo QR do livro. Sem conta. */
@ApiTags('public')
@Public()
@Controller('public/voice')
export class PublicVoiceController {
  constructor(private readonly voiceBook: VoiceBookService) {}

  @Get('tables/:token')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Dados da mesa para a página de gravação' })
  table(@Param('token') token: string) {
    return this.voiceBook.tableInfo(token);
  }

  // Poucas gravações por minuto e por IP: cada uma ocupa disco e pode ser transcrita
  @Post('tables/:token/messages')
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('audio', { storage: memoryStorage(), limits: { fileSize: MAX_AUDIO_BYTES, files: 1 } }))
  @ApiOperation({ summary: 'Enviar uma mensagem de voz (multipart: audio, name, code, durationSec)' })
  record(
    @Param('token') token: string,
    @Body() body: RecordVoiceMessageDto,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ) {
    if (!file?.buffer) throw new BadRequestException('A gravação não chegou. Tente de novo.');
    return this.voiceBook.record(token, file.buffer, body);
  }

  @Get('messages/:token')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Mensagem para ouvir (QR impresso no livro)' })
  listen(@Param('token') token: string) {
    return this.voiceBook.listen(token);
  }
}
