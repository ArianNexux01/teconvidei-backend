import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { InvitationThemeService } from './invitation-theme.service';

/** Se o estilo do convite demorar mais do que isto, a página abre com o estilo da casa. */
export const INVITE_THEME_WAIT_MS = 12_000;

/**
 * Página pessoal do convite (o envelope que o convidado abre), sem login: o token pessoal do
 * convidado identifica-o. Os campos são escolhidos um a um, para que um campo novo da base de dados
 * nunca fique visível por acidente. O endereço do site do casamento só sai se a página pública estiver ligada.
 */
@Injectable()
export class InvitePageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly themes: InvitationThemeService,
  ) {}

  private async findGuest(token: string) {
    if (!token || token.length < 16) throw new NotFoundException('Convite não encontrado');
    const guest = await this.prisma.guest.findUnique({
      where: { invitationToken: token },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        rsvpStatus: true,
        plusOne: true,
        plusOneName: true,
        wedding: {
          select: {
            slug: true,
            publicPageEnabled: true,
            invitationTemplate: true,
            coupleName1: true,
            coupleName2: true,
            eventType: true,
            weddingDate: true,
            ceremonyTime: true,
            ceremonyVenue: true,
            ceremonyAddress: true,
            ceremonyCity: true,
            ceremonyGoogleMapsLink: true,
            receptionTime: true,
            receptionVenue: true,
            receptionAddress: true,
            receptionCity: true,
            receptionGoogleMapsLink: true,
            dressCode: true,
            customMessage: true,
          },
        },
      },
    });
    if (!guest) throw new NotFoundException('Convite não encontrado');
    return guest;
  }

  async getInvite(token: string) {
    const { id, wedding, ...guest } = await this.findGuest(token);
    const { slug, publicPageEnabled, invitationTemplate, ...event } = wedding;

    const [rendered] = await Promise.all([
      this.themeWithin(invitationTemplate, INVITE_THEME_WAIT_MS),
      // Abrir o envelope conta como "aberto"
      this.prisma.invitation.updateMany({
        where: { guests: { some: { id } }, status: { in: ['SENT', 'DELIVERED'] } },
        data: { status: 'OPENED', openedAt: new Date() },
      }),
    ]);

    return {
      guest,
      wedding: { ...event, siteSlug: publicPageEnabled && slug ? slug : null },
      // O aspeto do convite escolhido. O nome do modelo não sai: só as cores, letras e a versão da arte.
      theme: rendered ? { ...rendered.theme, backdropVersion: rendered.version } : null,
    };
  }

  /** A arte de fundo do convite (JPEG, sem texto), ou null se não houver. */
  async getBackdrop(token: string): Promise<Buffer | null> {
    const { wedding } = await this.findGuest(token);
    const rendered = await this.themes.getTheme(wedding.invitationTemplate).catch(() => null);
    return rendered?.backdrop ?? null;
  }

  private themeWithin(templateName: string, ms: number) {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), ms)));
    return Promise.race([this.themes.getTheme(templateName).catch(() => null), timeout]).finally(() => clearTimeout(timer));
  }
}
