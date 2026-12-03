import { Controller, Get, Post, Put, Body, Param, Query, HttpCode } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { InvitationService } from '../../application/services/invitation.service';
import { CreateInvitationDto, SendToGuestsDto } from '../../application/dtos/invitation.dto';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';
import { CurrentUser, CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';

// Endpoints públicos identificados por token: limite mais apertado contra adivinhação de tokens
const PUBLIC_TOKEN_LIMIT = { default: { limit: 30, ttl: 60000 } };

@ApiTags('invitations')
@Controller('invitations')
export class InvitationController {
  constructor(private readonly invitationService: InvitationService) {}

  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Criar novo convite' })
  async create(@CurrentUser() user: CurrentUserData, @Body() dto: CreateInvitationDto) {
    return this.invitationService.create(user, dto);
  }

  @Post('send-to-guests')
  @HttpCode(202)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Criar e enviar o convite aos convidados escolhidos (envio em segundo plano)' })
  async sendToGuests(@CurrentUser() user: CurrentUserData, @Body() dto: SendToGuestsDto) {
    return this.invitationService.sendToGuests(user, dto);
  }

  @Get()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar convites por casamento' })
  async findByWedding(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string) {
    return this.invitationService.findByWedding(user, weddingId);
  }

  @Public()
  @Throttle(PUBLIC_TOKEN_LIMIT)
  @Get('token/:token')
  @ApiOperation({ summary: 'Obter convite por token (público)' })
  async findByToken(@Param('token') token: string) {
    return this.invitationService.findByToken(token);
  }

  @Put(':id/send')
  @HttpCode(202)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Iniciar o envio do convite (corre em segundo plano; consulte o progresso na listagem)' })
  async send(@CurrentUser() user: CurrentUserData, @Param('id') id: string) {
    return this.invitationService.send(user, id);
  }

  @Public()
  @Throttle(PUBLIC_TOKEN_LIMIT)
  @Put('token/:token/opened')
  @ApiOperation({ summary: 'Marcar convite como aberto' })
  async markAsOpened(@Param('token') token: string) {
    return this.invitationService.markAsOpened(token);
  }

  @Public()
  @Throttle(PUBLIC_TOKEN_LIMIT)
  @Put('token/:token/responded')
  @ApiOperation({ summary: 'Marcar convite como respondido' })
  async markAsResponded(@Param('token') token: string) {
    return this.invitationService.markAsResponded(token);
  }

  @Public()
  @Throttle(PUBLIC_TOKEN_LIMIT)
  @Get('validate/:token')
  @ApiOperation({ summary: 'Validar QR Code / Token do convite' })
  async validateToken(@Param('token') token: string) {
    return this.invitationService.validateInvitationToken(token);
  }

  @Post('validate/:token/checkin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Check-in na entrada (requer login do dono do casamento ou admin)' })
  async checkIn(@CurrentUser() user: CurrentUserData, @Param('token') token: string) {
    return this.invitationService.markAsValidated(user, token);
  }
}
