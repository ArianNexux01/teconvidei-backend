import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import type { Page } from 'puppeteer';
import { renderInvitationTemplate } from '../invitation-template-renderer';
import { PROBE_MARKERS, ProbeResult, probeInvitation } from '../invitation-theme-probe';
import { PublicTheme, buildPublicTheme } from '../invitation-theme';
import { InvitationHTMLPDFService } from './invitation-html-pdf.service';

export interface RenderedTheme {
  theme: PublicTheme;
  /** Arte do convite sem texto nem QR Code (JPEG). */
  backdrop: Buffer;
  /** Muda quando o modelo muda: serve para o browser guardar a imagem em cache. */
  version: string;
}

/** Tamanho de uma folha A4 a 96 dpi, o mesmo dos PDFs. */
const PAGE = { width: 794, height: 1123 };
const MAX_CACHED = 60;
const RETRY_AFTER_FAILURE_MS = 5 * 60_000;
/** QR Code vazio: o lugar fica reservado mas a imagem não aparece na arte. */
const BLANK_QR = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

/**
 * Lê o aspeto de um modelo de convite (tipos de letra, cores, arte de fundo) para a página pública
 * do evento ter o mesmo estilo do convite escolhido. Desenha o modelo com dados de amostra no
 * Chromium dos PDFs, mede-o e guarda o resultado em memória enquanto o modelo não mudar.
 */
@Injectable()
export class InvitationThemeService {
  private readonly logger = new Logger(InvitationThemeService.name);
  private readonly cache = new Map<string, Promise<RenderedTheme | null>>();
  private readonly failures = new Map<string, number>();

  constructor(private readonly renderer: InvitationHTMLPDFService) {}

  /** O tema do modelo, ou null se não for possível desenhá-lo (a página usa então o estilo da casa). */
  async getTheme(templateName: string): Promise<RenderedTheme | null> {
    const { key, html } = await this.renderer.loadTemplate(templateName);

    const failedAt = this.failures.get(key);
    if (failedAt && Date.now() - failedAt < RETRY_AFTER_FAILURE_MS) return null;

    let pending = this.cache.get(key);
    if (!pending) {
      pending = this.render(key, html).catch((error) => {
        this.logger.warn(`Não foi possível ler o estilo do modelo ${key}: ${(error as Error).message}`);
        this.cache.delete(key);
        this.failures.set(key, Date.now());
        return null;
      });
      this.cache.set(key, pending);
      // Os mais antigos saem primeiro (um Map guarda a ordem de entrada)
      while (this.cache.size > MAX_CACHED) this.cache.delete(this.cache.keys().next().value as string);
    }
    return pending;
  }

  private async render(key: string, templateHtml: string): Promise<RenderedTheme> {
    const html = renderInvitationTemplate(
      templateHtml,
      {
        guestName: 'Convidado',
        coupleName1: PROBE_MARKERS.name1,
        coupleName2: PROBE_MARKERS.name2,
        weddingDate: new Date('2027-03-10T12:00:00Z'),
        ceremonyTime: PROBE_MARKERS.time,
        ceremonyVenue: PROBE_MARKERS.venue,
        ceremonyAddress: 'Rua das Flores, 12',
        receptionTime: '19h00',
        receptionVenue: 'Salão Real',
        dressCode: 'Formal',
        customMessage: 'Com muito carinho, convidamos para celebrar connosco.',
        rsvpUrl: 'https://teconvidei.com',
        inviteCode: 'ABC-123',
      } as Parameters<typeof renderInvitationTemplate>[1],
      BLANK_QR,
    );

    return this.renderer.withPage(async (page) => {
      await page.setViewport({ ...PAGE, deviceScaleFactor: 1.5 });
      await this.renderer.loadContent(page, html);

      const probe: ProbeResult = await page.evaluate(probeInvitation, PROBE_MARKERS);
      const backdrop = Buffer.from(await page.screenshot({ type: 'jpeg', quality: 82 }));
      const background = await this.measureBackground(page);

      return {
        theme: buildPublicTheme(probe, background),
        backdrop,
        version: createHash('sha1').update(key).digest('hex').slice(0, 12),
      };
    });
  }

  /**
   * Cor dominante do meio da folha, onde estava o texto: é sobre ela que o convite pousa as letras.
   * Usa a mediana de cada canal, para que flores ou filetes perdidos não puxem a cor.
   */
  private async measureBackground(page: Page): Promise<string | null> {
    const sample = await page.screenshot({
      type: 'png',
      encoding: 'base64',
      clip: { x: PAGE.width * 0.2, y: PAGE.height * 0.25, width: PAGE.width * 0.6, height: PAGE.height * 0.5, scale: 0.1 },
    });
    return page.evaluate(async (src: string) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx || !canvas.width || !canvas.height) return null;
      ctx.drawImage(img, 0, 0);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const channels: number[][] = [[], [], []];
      for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) channels[c].push(data[i + c]);
      const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
      return `rgb(${median(channels[0])}, ${median(channels[1])}, ${median(channels[2])})`;
    }, `data:image/png;base64,${sample}`);
  }
}
