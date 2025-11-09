import { Controller, Get, Post, Put, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { InvitationService, CreateInvitationDto } from '../../application/services/invitation.service';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';

@ApiTags('invitations')
@Controller('invitations')
export class InvitationController {
  constructor(private readonly invitationService: InvitationService) {}

  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Criar novo convite' })
  async create(@Body() dto: CreateInvitationDto) {
    return this.invitationService.create(dto);
  }

  @Get()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar convites por casamento' })
  async findByWedding(@Query('weddingId') weddingId: string) {
    return this.invitationService.findByWedding(weddingId);
  }

  @Public()
  @Get('token/:token')
  @ApiOperation({ summary: 'Obter convite por token (público)' })
  async findByToken(@Param('token') token: string) {
    return this.invitationService.findByToken(token);
  }

  @Put(':id/send')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Enviar convite' })
  async send(@Param('id') id: string) {
    return this.invitationService.send(id);
  }

  @Public()
  @Put('token/:token/opened')
  @ApiOperation({ summary: 'Marcar convite como aberto' })
  async markAsOpened(@Param('token') token: string) {
    return this.invitationService.markAsOpened(token);
  }

  @Public()
  @Put('token/:token/responded')
  @ApiOperation({ summary: 'Marcar convite como respondido' })
  async markAsResponded(@Param('token') token: string) {
    return this.invitationService.markAsResponded(token);
  }

  @Public()
  @Get('validate/:token')
  @ApiOperation({ summary: 'Validar QR Code / Token do convite' })
  async validateToken(@Param('token') token: string) {
    return this.invitationService.validateInvitationToken(token);
  }

  @Public()
  @Post('validate/:token/checkin')
  @ApiOperation({ summary: 'Marcar convite como validado (check-in)' })
  async checkIn(
    @Param('token') token: string,
    @Body('validatedBy') validatedBy: string,
  ) {
    return this.invitationService.markAsValidated(token, validatedBy);
  }
}

