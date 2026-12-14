import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { escapeHtml } from '@shared/utils/escape-html';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { InvitationHTMLPDFService } from './invitation-html-pdf.service';
import { NotificationService, normalizePhone } from '@modules/notifications/application/services/notification.service';
import { formatInviteCode, generateInviteCode } from '@shared/utils/invite-code';
import { CreateInvitationDto, SendToGuestsDto, RsvpDto } from '../dtos/invitation.dto';

/** Campos do casamento que um convidado pode ver. */
const PUBLIC_WEDDING_SELECT = {
  id: true,
  coupleName1: true,
  coupleName2: true,
  weddingDate: true,
  ceremonyTime: true,
  receptionTime: true,
  ceremonyVenue: true,
  ceremonyAddress: true,
  receptionVenue: true,
  receptionAddress: true,
  dressCode: true,
  customMessage: true,
  templateTheme: true,
  invitationTemplate: true,
} as const;

/** Quantos convites são gerados e enviados em simultâneo. */
const SEND_CONCURRENCY = 3;

@Injectable()
export class InvitationService implements OnModuleInit {
  private readonly logger = new Logger(InvitationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pdfService: InvitationHTMLPDFService,
    private readonly notificationService: NotificationService,
    private readonly access: AccessService,
  ) {}

  /**
   * Se o servidor reiniciou a meio de um envio, esse envio perdeu-se. Em vez de ficar para sempre
   * em "A enviar", volta a rascunho com uma explicação, e o utilizador pode enviar de novo.
   */
  async onModuleInit() {
    try {
      const stale = await this.prisma.invitation.updateMany({
        where: { status: 'SENDING' },
        data: { status: 'DRAFT', sendError: 'O envio foi interrompido. Pode enviar de novo.' },
      });
      if (stale.count > 0) this.logger.warn(`${stale.count} envio(s) interrompido(s) pelo reinício do servidor`);
    } catch (error) {
      this.logger.error(`Não foi possível recuperar envios pendentes: ${(error as Error).message}`);
    }
  }

  async create(user: CurrentUserData, dto: CreateInvitationDto) {
    await this.access.assertWeddingAccess(user, dto.weddingId);

    // Todos os convidados têm de pertencer a este casamento
    const guestIds = [...new Set(dto.guestIds)];
    const validGuests = await this.prisma.guest.count({
      where: { id: { in: guestIds }, weddingId: dto.weddingId },
    });
    if (validGuests !== guestIds.length) {
      throw new BadRequestException('Um ou mais convidados não pertencem a este casamento');
    }

    return this.prisma.invitation.create({
      data: {
        weddingId: dto.weddingId,
        type: dto.type || 'FORMAL_INVITATION',
        status: 'DRAFT',
        guests: {
          connect: guestIds.map((id) => ({ id })),
        },
      },
      include: {
        guests: true,
      },
    });
  }

  /**
   * Fluxo da lista de convidados: escolhe-se quem convidar e envia-se logo.
   * Quem não tem email nem telemóvel fica de fora (a interface avisa antes).
   */
  async sendToGuests(user: CurrentUserData, dto: SendToGuestsDto) {
    await this.access.assertWeddingAccess(user, dto.weddingId);

    const guests = await this.prisma.guest.findMany({
      where: { id: { in: [...new Set(dto.guestIds)] }, weddingId: dto.weddingId },
      select: { id: true, email: true, phone: true },
    });
    const reachable = guests.filter((guest) => guest.email || normalizePhone(guest.phone));
    if (reachable.length === 0) {
      throw new BadRequestException('Nenhum dos convidados escolhidos tem email ou telemóvel.');
    }

    const invitation = await this.create(user, {
      weddingId: dto.weddingId,
      guestIds: reachable.map((guest) => guest.id),
      type: 'FORMAL_INVITATION',
    });
    await this.send(user, invitation.id);

    return { invitationId: invitation.id, queued: reachable.length, skipped: guests.length - reachable.length };
  }

  async findByWedding(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);

    return this.prisma.invitation.findMany({
      where: { weddingId },
      include: {
        guests: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Público: devolve só o necessário, nunca a lista completa de convidados com dados pessoais. */
  async findByToken(token: string) {
    return this.prisma.invitation.findUnique({
      where: { token },
      include: {
        wedding: { select: PUBLIC_WEDDING_SELECT },
        guests: { select: { id: true, firstName: true, lastName: true, rsvpStatus: true } },
      },
    });
  }

  /**
   * Inicia o envio e responde logo. Gerar os PDFs e enviar os emails de um evento grande demora
   * minutos, por isso corre em segundo plano; o progresso fica no próprio convite
   * (sendTotal, sendSent, sendFailed, sendSkipped) e a interface consulta-o.
   */
  async send(user: CurrentUserData, id: string) {
    await this.access.assertInvitationAccess(user, id);

    const invitation = await this.prisma.invitation.findUnique({
      where: { id },
      include: { guests: { select: { id: true, email: true, phone: true } } },
    });
    if (!invitation) {
      throw new NotFoundException('Convite não encontrado');
    }

    if (!invitation.guests.some((guest) => guest.email || normalizePhone(guest.phone))) {
      throw new BadRequestException('Nenhum convidado deste convite tem email ou telemóvel. Adicione contactos antes de enviar.');
    }

    // Reserva atómica: dois pedidos ao mesmo tempo não enviam o mesmo convite duas vezes
    const claimed = await this.prisma.invitation.updateMany({
      where: { id, status: { not: 'SENDING' } },
      data: {
        status: 'SENDING',
        sendTotal: invitation.guests.length,
        sendSent: 0,
        sendFailed: 0,
        sendSkipped: 0,
        sendError: null,
      },
    });
    if (claimed.count === 0) {
      throw new ConflictException('Este convite já está a ser enviado.');
    }

    // Não se espera pelo resultado: o pedido termina já
    void this.processSend(id).catch((error) =>
      this.logger.error(`Falha inesperada no envio do convite ${id}: ${(error as Error).message}`),
    );

    return this.prisma.invitation.findUnique({ where: { id }, include: { guests: true } });
  }

  /** Corre em segundo plano. Nunca deixa o convite preso em "A enviar". */
  async processSend(id: string) {
    try {
      const invitation = await this.prisma.invitation.findUnique({
        where: { id },
        include: { guests: true, wedding: true },
      });
      if (!invitation) return;

      const wedding = invitation.wedding;
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';

      const { tokens, codes } = await this.ensureGuestCredentials(invitation.guests, wedding.id);

      const withEmail = invitation.guests.filter((guest) => guest.email || normalizePhone(guest.phone));
      const skipped = invitation.guests.length - withEmail.length;
      if (skipped > 0) {
        await this.prisma.invitation.update({ where: { id }, data: { sendSkipped: skipped } });
      }

      let sent = 0;
      let failed = 0;
      let lastError = '';

      for (let i = 0; i < withEmail.length; i += SEND_CONCURRENCY) {
        const batch = withEmail.slice(i, i + SEND_CONCURRENCY);

        await Promise.all(
          batch.map(async (guest) => {
            const token = tokens.get(guest.id)!;
            const inviteCode = formatInviteCode(codes.get(guest.id)!);
            const phone = normalizePhone(guest.phone);
            try {
              const rsvpUrl = `${frontendUrl}/rsvp/${token}`;
              // A página do convite (o envelope) tem tudo, incluindo o botão de confirmar
              const inviteUrl = `${frontendUrl}/convite/${token}`;
              let reached = false;
              const channelErrors: string[] = [];

              if (guest.email) {
                try {
                  // O PDF é um extra: se falhar, o email segue na mesma com o link e o código
                  let pdfBuffer: Buffer | null = null;
                  try {
                    pdfBuffer = await this.pdfService.generateInvitationPDF(
                      this.buildPdfData(guest, wedding, rsvpUrl, inviteCode),
                      token,
                    );
                  } catch (error) {
                    this.logger.error(`PDF do convidado ${guest.id} não gerado, envio sem anexo: ${(error as Error).message}`);
                  }

                  await this.notificationService.sendEmail({
                    to: guest.email,
                    subject: `Convite de Casamento - ${wedding.coupleName1} & ${wedding.coupleName2}`,
                    html: this.buildEmailHtml(guest.firstName, wedding, rsvpUrl, inviteCode, inviteUrl),
                    attachments: pdfBuffer
                      ? [{ filename: `convite-${guest.id}.pdf`, content: pdfBuffer, contentType: 'application/pdf' }]
                      : undefined,
                  });
                  reached = true;
                } catch (error) {
                  channelErrors.push(`email: ${(error as Error).message}`);
                }
              }

              if (phone) {
                try {
                  await this.notificationService.sendSMS(phone, this.buildSmsText(wedding, inviteUrl, inviteCode));
                  reached = true;
                } catch (error) {
                  channelErrors.push(`SMS: ${(error as Error).message}`);
                }
              }

              if (!reached) throw new Error(channelErrors.join('; ') || 'Sem canal de envio');
              if (channelErrors.length > 0) {
                this.logger.warn(`Convite do convidado ${guest.id} chegou por um canal, mas falhou outro: ${channelErrors.join('; ')}`);
              }

              await this.prisma.guest.update({ where: { id: guest.id }, data: { invitationSentAt: new Date() } });
              sent++;
              await this.prisma.invitation.update({ where: { id }, data: { sendSent: { increment: 1 } } });
            } catch (error) {
              failed++;
              lastError = (error as Error).message;
              this.logger.error(`Falha ao enviar convite ao convidado ${guest.id}: ${lastError}`);
              await this.prisma.invitation.update({ where: { id }, data: { sendFailed: { increment: 1 } } });
            }
          }),
        );
      }

      if (sent === 0) {
        await this.prisma.invitation.update({
          where: { id },
          data: {
            status: 'DRAFT',
            sendError:
              failed > 0
                ? `Não foi possível enviar nenhum convite (${lastError.slice(0, 300)}). Tente novamente.`
                : 'Nenhum convidado deste convite tem email ou telemóvel.',
          },
        });
        return;
      }

      // Só passa a "Enviado" se ainda estiver a enviar: se entretanto um convidado já respondeu,
      // o estado mais avançado (Respondido) não é desfeito.
      await this.prisma.invitation.updateMany({ where: { id, status: 'SENDING' }, data: { status: 'SENT' } });
      await this.prisma.invitation.update({ where: { id }, data: { sentAt: new Date() } });
    } catch (error) {
      this.logger.error(`Erro no envio do convite ${id}: ${(error as Error).message}`);
      await this.prisma.invitation
        .updateMany({
          where: { id, status: 'SENDING' },
          data: { status: 'DRAFT', sendError: 'Ocorreu um erro durante o envio. Tente novamente.' },
        })
        .catch(() => undefined);
    }
  }

  /** Texto curto e sem acentos: com acentos o SMS passa a UCS-2 e cabe metade dos caracteres. */
  private buildSmsText(
    wedding: { coupleName1: string; coupleName2: string; weddingDate: Date | null },
    inviteUrl: string,
    inviteCode: string,
  ): string {
    const strip = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const date = wedding.weddingDate ? ` em ${wedding.weddingDate.toLocaleDateString('pt-PT')}` : '';
    return strip(
      `Convite: ${wedding.coupleName1} e ${wedding.coupleName2}${date}. Codigo de entrada: ${inviteCode}. Abra o convite e confirme presenca: ${inviteUrl}`,
    );
  }

  /**
   * Garante que cada convidado tem token (QR code / RSVP) e código curto de entrada.
   * Ambos são estáveis: reenviar ou imprimir de novo não invalida o que o convidado já tem.
   */
  async ensureGuestCredentials(
    guests: { id: string; invitationToken: string | null; inviteCode: string | null }[],
    weddingId: string,
  ) {
    const tokens = new Map<string, string>();
    const codes = new Map<string, string>();
    for (const guest of guests) {
      let token = guest.invitationToken;
      if (!token) {
        token = this.pdfService.generateInvitationToken();
        await this.prisma.guest.update({ where: { id: guest.id }, data: { invitationToken: token } });
      }
      tokens.set(guest.id, token);
      codes.set(guest.id, guest.inviteCode || (await this.assignInviteCode(guest.id, weddingId)));
    }
    return { tokens, codes };
  }

  /**
   * Um PDF por convidado, juntos num só ficheiro (uma página A4 por convite), para a gráfica.
   * Os convites impressos usam o mesmo token e código que os digitais: validam a entrada da mesma forma.
   */
  async renderPrintBatch(weddingId: string, guestIds: string[]): Promise<Buffer> {
    const wedding = await this.prisma.wedding.findUnique({ where: { id: weddingId } });
    if (!wedding) throw new NotFoundException('Casamento não encontrado');

    const guests = await this.prisma.guest.findMany({
      where: { weddingId, id: { in: guestIds } },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });
    if (guests.length === 0) throw new BadRequestException('Nenhum convidado desta encomenda existe ainda.');

    const { tokens, codes } = await this.ensureGuestCredentials(guests, weddingId);
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';

    const { PDFDocument } = await import('pdf-lib');
    const merged = await PDFDocument.create();

    // Um de cada vez: o Puppeteer é pesado e a ordem das páginas tem de se manter
    for (const guest of guests) {
      const token = tokens.get(guest.id)!;
      const buffer = await this.pdfService.generateInvitationPDF(
        this.buildPdfData(guest, wedding, `${frontendUrl}/rsvp/${token}`, formatInviteCode(codes.get(guest.id)!)),
        token,
      );
      const doc = await PDFDocument.load(buffer);
      const pages = await merged.copyPages(doc, doc.getPageIndices());
      pages.forEach((page) => merged.addPage(page));
    }

    return Buffer.from(await merged.save());
  }

  private buildPdfData(
    guest: { firstName: string; lastName: string },
    wedding: {
      coupleName1: string;
      coupleName2: string;
      weddingDate: Date | null;
      ceremonyTime: string | null;
      ceremonyVenue: string | null;
      ceremonyAddress: string | null;
      ceremonyGoogleMapsLink: string | null;
      receptionTime: string | null;
      receptionVenue: string | null;
      receptionAddress: string | null;
      receptionGoogleMapsLink: string | null;
      customMessage: string | null;
      dressCode: string | null;
      invitationTemplate: string | null;
    },
    rsvpUrl: string,
    inviteCode: string,
  ) {
    const last = guest.lastName?.trim();
    return {
      guestName: last && last !== guest.firstName.trim() ? `${guest.firstName} ${last}` : guest.firstName,
      coupleName1: wedding.coupleName1,
      coupleName2: wedding.coupleName2,
      weddingDate: wedding.weddingDate || new Date(),
      ceremonyTime: wedding.ceremonyTime || undefined,
      ceremonyVenue: wedding.ceremonyVenue || undefined,
      ceremonyAddress: wedding.ceremonyAddress || undefined,
      ceremonyGoogleMapsLink: wedding.ceremonyGoogleMapsLink || undefined,
      receptionTime: wedding.receptionTime || undefined,
      receptionVenue: wedding.receptionVenue || undefined,
      receptionAddress: wedding.receptionAddress || undefined,
      receptionGoogleMapsLink: wedding.receptionGoogleMapsLink || undefined,
      customMessage: wedding.customMessage || undefined,
      dressCode: wedding.dressCode || undefined,
      template: wedding.invitationTemplate || 'romantic',
      rsvpUrl,
      inviteCode,
    };
  }

  /** Atribui um código curto ao convidado; repete se coincidir com outro do mesmo casamento. */
  private async assignInviteCode(guestId: string, weddingId: string): Promise<string> {
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = generateInviteCode();
      try {
        await this.prisma.guest.update({ where: { id: guestId }, data: { inviteCode: code } });
        return code;
      } catch (error: any) {
        if (error?.code !== 'P2002') throw error;
      }
    }
    throw new Error(`Não foi possível gerar um código único para o casamento ${weddingId}`);
  }

  private buildEmailHtml(
    firstName: string,
    wedding: {
      coupleName1: string;
      coupleName2: string;
      weddingDate: Date | null;
      ceremonyTime: string | null;
      ceremonyVenue: string | null;
    },
    rsvpUrl: string,
    inviteCode: string,
    inviteUrl?: string,
  ): string {
    const date = wedding.weddingDate?.toLocaleDateString('pt-BR');

    return `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #E91E63; text-align: center;">Você está convidado!</h2>
        <p>Olá, ${escapeHtml(firstName)}!</p>
        <p>
          Com grande alegria, <strong>${escapeHtml(wedding.coupleName1)}</strong> e
          <strong>${escapeHtml(wedding.coupleName2)}</strong> convidam você para celebrar
          este momento especial!
        </p>
        ${date ? `<p><strong>Data:</strong> ${escapeHtml(date)}</p>` : ''}
        ${wedding.ceremonyTime ? `<p><strong>Horário:</strong> ${escapeHtml(wedding.ceremonyTime)}</p>` : ''}
        ${wedding.ceremonyVenue ? `<p><strong>Local:</strong> ${escapeHtml(wedding.ceremonyVenue)}</p>` : ''}
        <hr style="border: 1px solid #FCE4EC; margin: 20px 0;" />
        <p style="font-size: 14px; color: #666;">
          Seu convite está anexado a este email em formato PDF.
          <strong>Apresente o QR Code na entrada do evento.</strong>
        </p>
        <div style="text-align: center; margin: 24px 0; padding: 16px; background: #FCE4EC; border-radius: 6px;">
          <div style="font-size: 12px; color: #666; text-transform: uppercase; letter-spacing: 2px;">Código do convite</div>
          <div style="font-family: 'Courier New', monospace; font-size: 30px; letter-spacing: 6px; font-weight: bold; color: #222; margin-top: 6px;">${escapeHtml(inviteCode)}</div>
          <div style="font-size: 12px; color: #666; margin-top: 6px;">Sem o QR Code, basta dizer este código ao protocolo à entrada.</div>
        </div>
        ${
          inviteUrl
            ? `<p style="text-align: center; margin-top: 30px;">
          <a href="${escapeHtml(inviteUrl)}"
             style="background-color: #A83A5A; color: white; padding: 14px 34px; text-decoration: none; border-radius: 5px; display: inline-block; font-size: 16px;">
            Abrir o meu convite
          </a>
        </p>`
            : ''
        }
        <p style="text-align: center; margin-top: ${inviteUrl ? '14px' : '30px'};">
          <a href="${escapeHtml(rsvpUrl)}"
             style="background-color: #E91E63; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">
            Confirmar Presença
          </a>
        </p>
        <p style="font-size: 12px; color: #999; text-align: center; margin-top: 40px;">
          Te Convidei
        </p>
      </div>
    `;
  }

  async markAsOpened(token: string) {
    return this.prisma.invitation.updateMany({
      where: { token, status: { notIn: ['RESPONDED', 'SENDING'] } },
      data: {
        status: 'OPENED',
        openedAt: new Date(),
      },
    });
  }

  async markAsResponded(token: string) {
    return this.prisma.invitation.updateMany({
      where: { token },
      data: {
        status: 'RESPONDED',
        respondedAt: new Date(),
      },
    });
  }

  /**
   * RSVP, passo 1: dados para o formulário do convidado, identificado pelo token pessoal.
   */
  async getRsvp(token: string) {
    const guest = await this.findGuestByToken(token, {
      id: true,
      firstName: true,
      lastName: true,
      rsvpStatus: true,
      plusOne: true,
      plusOneName: true,
      attendingCeremony: true,
      attendingReception: true,
      dietaryRestrictions: true,
      allergies: true,
      seatingWish: true,
      wedding: { select: PUBLIC_WEDDING_SELECT },
    });

    // Ver o convite conta como "aberto"
    await this.prisma.invitation.updateMany({
      where: {
        guests: { some: { id: guest.id } },
        status: { in: ['SENT', 'DELIVERED'] },
      },
      data: { status: 'OPENED', openedAt: new Date() },
    });

    const { wedding, ...guestData } = guest;
    const pass = guest.rsvpStatus === 'ACCEPTED' ? await this.buildEntryPass(guest.id, token, wedding.id) : null;
    return { guest: guestData, wedding, pass };
  }

  /**
   * Passe de entrada para quem aceitou: QR Code (o mesmo do convite), código curto e mesa, se já
   * tiver uma. Só é mostrado ao próprio convidado, que é quem tem o token.
   */
  private async buildEntryPass(guestId: string, token: string, weddingId: string) {
    const guest = await this.prisma.guest.findUnique({
      where: { id: guestId },
      select: { inviteCode: true, table: { select: { name: true } } },
    });
    const code = guest?.inviteCode || (await this.assignInviteCode(guestId, weddingId));
    const qrCodeDataUrl = await this.pdfService.generateQRCodeDataUrl(token).catch((error) => {
      this.logger.error(`QR Code do convidado ${guestId} não gerado: ${(error as Error).message}`);
      return null;
    });
    return {
      inviteCode: formatInviteCode(code),
      qrCodeDataUrl,
      table: guest?.table ? { name: guest.table.name } : null,
    };
  }

  /**
   * RSVP, passo 2: o convidado responde. Atualiza o convidado e marca os seus convites como respondidos.
   */
  async respond(token: string, dto: RsvpDto) {
    if (dto.rsvpStatus === 'PENDING') {
      throw new BadRequestException('Resposta inválida');
    }

    const guest = await this.findGuestByToken(token, { id: true, weddingId: true });
    const declined = dto.rsvpStatus === 'DECLINED';

    const updated = await this.prisma.guest.update({
      where: { id: guest.id },
      data: {
        rsvpStatus: dto.rsvpStatus,
        plusOne: declined ? false : dto.plusOne,
        plusOneName: declined || dto.plusOne === false ? null : dto.plusOneName,
        attendingCeremony: declined ? false : dto.attendingCeremony,
        attendingReception: declined ? false : dto.attendingReception,
        dietaryRestrictions: dto.dietaryRestrictions,
        allergies: dto.allergies,
        // Quem não vem não precisa de lugar; vazio apaga o pedido anterior
        seatingWish: declined ? null : dto.seatingWish === undefined ? undefined : dto.seatingWish.trim() || null,
      },
      select: { id: true, rsvpStatus: true, plusOne: true, plusOneName: true },
    });

    await this.prisma.invitation.updateMany({
      where: { guests: { some: { id: guest.id } } },
      data: { status: 'RESPONDED', respondedAt: new Date() },
    });

    const pass = updated.rsvpStatus === 'ACCEPTED' ? await this.buildEntryPass(guest.id, token, guest.weddingId) : null;
    return { ...updated, pass };
  }

  private async findGuestByToken<S extends Record<string, any>>(token: string, select: S) {
    if (!token || token.length < 16) {
      throw new NotFoundException('Convite não encontrado');
    }

    const guest = await this.prisma.guest.findUnique({
      where: { invitationToken: token },
      select: { ...select },
    });

    if (!guest) {
      throw new NotFoundException('Convite não encontrado');
    }

    return guest as any;
  }

  /**
   * Valida o token do QR Code e retorna os dados do convidado
   */
  async validateInvitationToken(token: string) {
    const guest = await this.prisma.guest.findUnique({
      where: { invitationToken: token },
      include: {
        wedding: true,
        table: true,
      },
    });

    if (!guest) {
      throw new NotFoundException('Convite não encontrado');
    }

    return {
      guest: {
        id: guest.id,
        firstName: guest.firstName,
        lastName: guest.lastName,
        rsvpStatus: guest.rsvpStatus,
        tableName: guest.table?.name,
      },
      wedding: {
        coupleName1: guest.wedding.coupleName1,
        coupleName2: guest.wedding.coupleName2,
        weddingDate: guest.wedding.weddingDate,
        ceremonyVenue: guest.wedding.ceremonyVenue,
        receptionVenue: guest.wedding.receptionVenue,
      },
      validatedAt: guest.invitationValidatedAt,
      validatedBy: guest.validatedBy,
    };
  }

  /**
   * Check-in na entrada. Requer utilizador autenticado dono do casamento (ou ADMIN),
   * e cada convite só pode ser usado uma vez.
   */
  async markAsValidated(user: CurrentUserData, token: string) {
    const guest = await this.prisma.guest.findUnique({
      where: { invitationToken: token },
      select: {
        id: true,
        weddingId: true,
        firstName: true,
        lastName: true,
        invitationValidatedAt: true,
        validatedBy: true,
      },
    });

    if (!guest) {
      throw new NotFoundException('Convite não encontrado');
    }

    await this.access.assertWeddingAccess(user, guest.weddingId);

    if (guest.invitationValidatedAt) {
      throw new ConflictException({
        message: 'Convite já utilizado',
        validatedAt: guest.invitationValidatedAt,
        validatedBy: guest.validatedBy,
      });
    }

    // Atómico: duas leituras em simultâneo não validam o mesmo convite duas vezes
    const result = await this.prisma.guest.updateMany({
      where: { id: guest.id, invitationValidatedAt: null },
      data: {
        invitationValidatedAt: new Date(),
        validatedBy: user.email ?? user.phone ?? null,
      },
    });

    if (result.count === 0) {
      throw new ConflictException({ message: 'Convite já utilizado' });
    }

    return {
      id: guest.id,
      firstName: guest.firstName,
      lastName: guest.lastName,
      validatedBy: user.email ?? user.phone ?? null,
    };
  }
}
