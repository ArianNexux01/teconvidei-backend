import { CanActivate, Body, Controller, ExecutionContext, Get, Injectable, Param, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';
import { CurrentUser, CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { DoorService, DoorSession } from '../../application/services/door.service';

class DoorLoginDto {
  @IsString() @MinLength(6) @MaxLength(20) code: string;
}

/** Valida o token de sessão do protocolo (cabeçalho Authorization: Bearer ...). */
@Injectable()
export class DoorGuard implements CanActivate {
  constructor(private readonly door: DoorService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const header: string = request.headers?.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) throw new UnauthorizedException('Sessão do protocolo em falta');
    request.doorSession = await this.door.verifySession(token);
    return true;
  }
}

type DoorRequest = { doorSession: DoorSession };

/**
 * Validação de entrada pública: sem conta, só com o código que o casal criou.
 * O @Public() desliga o login normal; o DoorGuard exige a sessão do protocolo.
 */
@ApiTags('door')
@Public()
@Controller('door')
export class DoorController {
  constructor(private readonly door: DoorService) {}

  // Poucas tentativas por minuto e por IP: o código não se adivinha por força bruta
  @Post('login')
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  @ApiOperation({ summary: 'Entrar na validação de entrada com o código do casal' })
  async login(@Body() dto: DoorLoginDto) {
    return this.door.login(dto.code);
  }

  @Get('guests')
  @UseGuards(DoorGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista de convidados e estado de entrada' })
  async guests(@Req() req: DoorRequest) {
    return this.door.listGuests(req.doorSession);
  }

  @Get('invite/:token')
  @UseGuards(DoorGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Dados de um convite lido por QR Code' })
  async invite(@Req() req: DoorRequest, @Param('token') token: string) {
    return this.door.getInviteByToken(req.doorSession, token);
  }

  // O código curto tem menos combinações que o token do QR: limita-se a procura
  @Get('code/:code')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @UseGuards(DoorGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Procurar um convidado pelo código do convite' })
  async inviteByCode(@Req() req: DoorRequest, @Param('code') code: string) {
    return this.door.getInviteByCode(req.doorSession, code);
  }

  @Post('invite/:token/checkin')
  @UseGuards(DoorGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Registar entrada a partir do QR Code' })
  async checkInByToken(@Req() req: DoorRequest, @Param('token') token: string) {
    return this.door.checkInByToken(req.doorSession, token);
  }

  @Post('guests/:guestId/checkin')
  @UseGuards(DoorGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Registar entrada escolhendo o convidado na lista' })
  async checkInGuest(@Req() req: DoorRequest, @Param('guestId') guestId: string) {
    return this.door.checkIn(req.doorSession, guestId);
  }
}

/** O casal vê e renova o seu código (login normal, dono do casamento ou ADMIN). */
@ApiTags('door')
@ApiBearerAuth()
@Controller('weddings/:weddingId/door-code')
export class DoorCodeController {
  constructor(private readonly door: DoorService) {}

  @Get()
  @ApiOperation({ summary: 'Código de validação de entrada (criado na primeira vez)' })
  async get(@CurrentUser() user: CurrentUserData, @Param('weddingId') weddingId: string) {
    return this.door.getCode(user, weddingId);
  }

  @Post('regenerate')
  @ApiOperation({ summary: 'Gerar um código novo; o anterior deixa de funcionar' })
  async regenerate(@CurrentUser() user: CurrentUserData, @Param('weddingId') weddingId: string) {
    return this.door.regenerateCode(user, weddingId);
  }
}
