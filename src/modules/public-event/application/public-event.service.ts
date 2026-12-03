import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { GalleryService } from '@modules/gallery/application/services/gallery.service';
import { InvitationThemeService } from '@modules/invitations/application/services/invitation-theme.service';

export const FIRST_PAGE_PHOTOS = 24;
export const MAX_PAGE_SIZE = 60;
/** Se o estilo do convite demorar mais do que isto, a página sai com o estilo da casa (e o estilo fica a ser preparado). */
export const THEME_WAIT_MS = 12_000;

/**
 * Página pública do evento (sem login). Só mostra o que o casal escolheu publicar: com a página
 * desligada responde 404, como se não existisse. Os campos são escolhidos um a um, para que um
 * campo novo da base de dados nunca fique público por acidente.
 */
@Injectable()
export class PublicEventService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gallery: GalleryService,
    private readonly themes: InvitationThemeService,
  ) {}

  private async findPublished(slug: string) {
    const wedding = await this.prisma.wedding.findUnique({
      where: { slug },
      select: {
        id: true,
        slug: true,
        coupleName1: true,
        coupleName2: true,
        eventType: true,
        weddingDate: true,
        ceremonyTime: true,
        receptionTime: true,
        ceremonyVenue: true,
        ceremonyAddress: true,
        ceremonyCity: true,
        ceremonyGoogleMapsLink: true,
        receptionVenue: true,
        receptionAddress: true,
        receptionCity: true,
        receptionGoogleMapsLink: true,
        dressCode: true,
        story: true,
        customMessage: true,
        templateTheme: true,
        invitationTemplate: true,
        publicPageEnabled: true,
        galleryUploadsOpen: true,
        galleryAutoApprove: true,
      },
    });
    if (!wedding || !wedding.publicPageEnabled) throw new NotFoundException('Evento não encontrado');
    return wedding;
  }

  async getEvent(slug: string) {
    const { id, publicPageEnabled, galleryAutoApprove, invitationTemplate, ...event } = await this.findPublished(slug);
    const [{ photos, total }, rendered] = await Promise.all([
      this.gallery.listApproved(id, 0, FIRST_PAGE_PHOTOS),
      this.themeWithin(invitationTemplate, THEME_WAIT_MS),
    ]);
    return {
      ...event,
      // O aspeto do convite escolhido. O nome do modelo não sai: só as cores, letras e a versão da arte.
      theme: rendered ? { ...rendered.theme, backdropVersion: rendered.version } : null,
      gallery: {
        uploadsOpen: event.galleryUploadsOpen,
        // O convidado sabe se a foto aparece logo ou depois de aprovada
        moderated: !galleryAutoApprove,
        total,
        photos,
      },
    };
  }

  /** A arte de fundo do convite do evento (JPEG), ou null se não houver. */
  async getBackdrop(slug: string): Promise<Buffer | null> {
    const { invitationTemplate } = await this.findPublished(slug);
    const rendered = await this.themes.getTheme(invitationTemplate).catch(() => null);
    return rendered?.backdrop ?? null;
  }

  private themeWithin(templateName: string, ms: number) {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), ms)));
    return Promise.race([this.themes.getTheme(templateName).catch(() => null), timeout]).finally(() => clearTimeout(timer));
  }

  async getPhotos(slug: string, page: number, pageSize: number) {
    const { id } = await this.findPublished(slug);
    const take = Math.min(Math.max(pageSize, 1), MAX_PAGE_SIZE);
    const skip = Math.max(page - 1, 0) * take;
    return this.gallery.listApproved(id, skip, take);
  }
}
