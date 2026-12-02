import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomInt } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { INVITE_CODE_LENGTH, normalizeInviteCode } from '@shared/utils/invite-code';

/** Sem 0/O, 1/I/L: o código é ditado e escrito à mão na porta do evento. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
const DOOR_TOKEN_TTL_SECONDS = 12 * 60 * 60;
export const DOOR_VALIDATED_BY = 'Protocolo';

const INVITE_VIEW_SELECT = {
  id: true,
  weddingId: true,
  firstName: true,
  lastName: true,
  rsvpStatus: true,
  invitationValidatedAt: true,
  validatedBy: true,
  table: { select: { name: true } },
  wedding: { select: { coupleName1: true, coupleName2: true, weddingDate: true, ceremonyVenue: true, receptionVenue: true } },
} as const;

type InviteViewRow = Prisma.GuestGetPayload<{ select: typeof INVITE_VIEW_SELECT }>;

export interface DoorSession {
  weddingId: string;
}

export function normalizeDoorCode(raw: string): string {
  return (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function formatDoorCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/**
 * Validação de entrada sem conta: o casal gera um código (Wedding.checkInCode) e entrega-o ao
 * protocolo. Com o código, o protocolo recebe um token de sessão limitado a este casamento, que só
 * serve para ver a lista de convidados e registar entradas.
 */
@Injectable()
export class DoorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  // ---- Lado do casal (autenticado) -------------------------------------------------------

  /** Devolve o código do casamento, criando-o na primeira vez. */
  async getCode(user: CurrentUserData, weddingId: string) {
    const wedding = await this.access.assertWeddingAccess(user, weddingId);
    const existing = await this.prisma.wedding.findUnique({ where: { id: wedding.id }, select: { checkInCode: true } });
    if (existing?.checkInCode) return { code: formatDoorCode(existing.checkInCode) };
    return this.regenerateCode(user, weddingId);
  }

  /** Cria um código novo. O anterior deixa de funcionar e as sessões já abertas continuam até expirar. */
  async regenerateCode(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = this.randomCode();
      try {
        await this.prisma.wedding.update({ where: { id: weddingId }, data: { checkInCode: code } });
        return { code: formatDoorCode(code) };
      } catch (error: any) {
        if (error?.code !== 'P2002') throw error; // só repete em colisão do índice único
      }
    }
    throw new ConflictException('Não foi possível gerar um código. Tente novamente.');
  }

  // ---- Lado do protocolo (código) --------------------------------------------------------

  async login(rawCode: string) {
    const code = normalizeDoorCode(rawCode);
    const wedding =
      code.length === CODE_LENGTH
        ? await this.prisma.wedding.findUnique({
            where: { checkInCode: code },
            select: { id: true, coupleName1: true, coupleName2: true, weddingDate: true },
          })
        : null;
    if (!wedding) throw new UnauthorizedException('Código inválido');

    const accessToken = await this.jwt.signAsync(
      { scope: 'door', weddingId: wedding.id },
      { secret: this.doorSecret(), expiresIn: DOOR_TOKEN_TTL_SECONDS },
    );
    return {
      accessToken,
      expiresIn: DOOR_TOKEN_TTL_SECONDS,
      wedding: { coupleName1: wedding.coupleName1, coupleName2: wedding.coupleName2, weddingDate: wedding.weddingDate },
    };
  }

  async verifySession(token: string): Promise<DoorSession> {
    try {
      const payload = await this.jwt.verifyAsync(token, { secret: this.doorSecret() });
      if (payload?.scope !== 'door' || !payload.weddingId) throw new Error('scope');
      return { weddingId: payload.weddingId as string };
    } catch {
      throw new UnauthorizedException('Sessão do protocolo inválida ou expirada');
    }
  }

  /** Só devolve o necessário à porta: nada de emails, telefones ou restrições alimentares. */
  async listGuests(session: DoorSession) {
    const [wedding, guests] = await Promise.all([
      this.prisma.wedding.findUnique({
        where: { id: session.weddingId },
        select: { coupleName1: true, coupleName2: true, weddingDate: true, ceremonyVenue: true },
      }),
      this.prisma.guest.findMany({
        where: { weddingId: session.weddingId },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          rsvpStatus: true,
          plusOne: true,
          plusOneName: true,
          invitationValidatedAt: true,
          validatedBy: true,
          table: { select: { name: true } },
        },
        orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      }),
    ]);

    const rows = guests.map((guest) => ({
      id: guest.id,
      firstName: guest.firstName,
      lastName: guest.lastName,
      rsvpStatus: guest.rsvpStatus,
      plusOne: guest.plusOne,
      plusOneName: guest.plusOneName,
      tableName: guest.table?.name ?? null,
      validatedAt: guest.invitationValidatedAt,
      validatedBy: guest.validatedBy,
    }));

    return {
      wedding,
      stats: { total: rows.length, checkedIn: rows.filter((row) => row.validatedAt).length },
      guests: rows,
    };
  }

  /** Dados de um convite lido por QR Code, desde que seja deste casamento. */
  async getInviteByToken(session: DoorSession, token: string) {
    const guest = await this.prisma.guest.findUnique({ where: { invitationToken: token }, select: INVITE_VIEW_SELECT });
    // Um QR de outro casamento é tratado como desconhecido: não revela que existe
    if (!guest || guest.weddingId !== session.weddingId) throw new NotFoundException('Convite não encontrado');
    return this.toInviteView(guest);
  }

  /** O convidado diz o código curto (K7M-29X) em vez de mostrar o QR Code. Só procura neste casamento. */
  async getInviteByCode(session: DoorSession, rawCode: string) {
    const code = normalizeInviteCode(rawCode);
    const guest =
      code.length === INVITE_CODE_LENGTH
        ? await this.prisma.guest.findUnique({
            where: { weddingId_inviteCode: { weddingId: session.weddingId, inviteCode: code } },
            select: INVITE_VIEW_SELECT,
          })
        : null;
    if (!guest) throw new NotFoundException('Código de convite não encontrado');
    return this.toInviteView(guest);
  }

  private toInviteView(guest: InviteViewRow) {
    return {
      guest: {
        id: guest.id,
        firstName: guest.firstName,
        lastName: guest.lastName,
        rsvpStatus: guest.rsvpStatus,
        tableName: guest.table?.name,
      },
      wedding: guest.wedding,
      validatedAt: guest.invitationValidatedAt,
      validatedBy: guest.validatedBy,
    };
  }

  async checkInByToken(session: DoorSession, token: string) {
    const guest = await this.prisma.guest.findUnique({ where: { invitationToken: token }, select: { id: true, weddingId: true } });
    if (!guest || guest.weddingId !== session.weddingId) throw new NotFoundException('Convite não encontrado');
    return this.checkIn(session, guest.id);
  }

  /** Check-in, por QR Code ou escolhendo o convidado na lista. Cada convite só entra uma vez. */
  async checkIn(session: DoorSession, guestId: string) {
    const guest = await this.prisma.guest.findFirst({
      where: { id: guestId, weddingId: session.weddingId },
      select: { id: true, firstName: true, lastName: true, invitationValidatedAt: true, validatedBy: true },
    });
    if (!guest) throw new NotFoundException('Convidado não encontrado');

    if (guest.invitationValidatedAt) {
      throw new ConflictException({
        message: 'Convite já utilizado',
        validatedAt: guest.invitationValidatedAt,
        validatedBy: guest.validatedBy,
      });
    }

    // Atómico: dois leitores em simultâneo não registam a mesma entrada duas vezes
    const result = await this.prisma.guest.updateMany({
      where: { id: guest.id, invitationValidatedAt: null },
      data: { invitationValidatedAt: new Date(), validatedBy: DOOR_VALIDATED_BY },
    });
    if (result.count === 0) throw new ConflictException({ message: 'Convite já utilizado' });

    return { id: guest.id, firstName: guest.firstName, lastName: guest.lastName, validatedBy: DOOR_VALIDATED_BY };
  }

  // ---- internos ---------------------------------------------------------------------------

  private randomCode(): string {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    return code;
  }

  /** Segredo próprio: um token do protocolo nunca é aceite como sessão de utilizador, nem o contrário. */
  private doorSecret(): string {
    const secret = this.config.get<string>('JWT_SECRET');
    if (!secret) throw new Error('JWT_SECRET não configurado');
    return `${secret}:door`;
  }
}
