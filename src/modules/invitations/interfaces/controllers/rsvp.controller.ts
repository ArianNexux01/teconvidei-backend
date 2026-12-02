import { Controller, Get, Post, Body, Param } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { InvitationService } from '../../application/services/invitation.service';
import { RsvpDto } from '../../application/dtos/invitation.dto';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';

/**
 * RSVP do convidado, sem login: o token pessoal do convite (Guest.invitationToken) identifica-o.
 */
@ApiTags('rsvp')
@Public()
@Throttle({ default: { limit: 30, ttl: 60000 } })
@Controller('rsvp')
export class RsvpController {
  constructor(private readonly invitationService: InvitationService) {}

  @Get(':token')
  @ApiOperation({ summary: 'Dados do convite para o formulário de RSVP' })
  async getRsvp(@Param('token') token: string) {
    return this.invitationService.getRsvp(token);
  }

  @Post(':token')
  @ApiOperation({ summary: 'Responder ao convite (aceitar, recusar ou talvez)' })
  async respond(@Param('token') token: string, @Body() dto: RsvpDto) {
    return this.invitationService.respond(token, dto);
  }
}
