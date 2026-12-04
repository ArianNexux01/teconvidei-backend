import { Injectable, Logger, NotFoundException, OnModuleDestroy } from '@nestjs/common';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as QRCode from 'qrcode';
import * as puppeteer from 'puppeteer';
import { randomBytes } from 'crypto';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { InvitationPDFData, TEMPLATE_NAME_PATTERN, renderInvitationTemplate } from '../invitation-template-renderer';

export type { InvitationPDFData };

/** Tempo máximo à espera dos recursos externos (tipos de letra) de cada modelo. */
const FONT_LOAD_TIMEOUT_MS = 8000;
const FONT_READY_TIMEOUT_MS = 3000;

@Injectable()
export class InvitationHTMLPDFService implements OnModuleDestroy {
  private readonly logger = new Logger(InvitationHTMLPDFService.name);
  private readonly templatesDir = path.join(
    __dirname,
    '../templates',
  );

  constructor(private readonly prisma: PrismaService) {}

  /** Nomes antigos que continuam a funcionar. Os restantes modelos são ficheiros <nome>.html. */
  private readonly legacyNames: Record<string, string> = {
    romantic: 'floral-elegante',
    elegant: 'classico',
    modern: 'moderno',
    minimalist: 'rustico',
    floral: 'botanico',
  };

  private static readonly DEFAULT_TEMPLATE = 'floral-elegante';

  /**
   * Gerar token único para o convite
   */
  generateInvitationToken(): string {
    return randomBytes(32).toString('hex');
  }

  /**
   * QR Code de entrada como Data URL (o mesmo do PDF; a porta valida-o pelo token)
   */
  async generateQRCodeDataUrl(token: string): Promise<string> {
    try {
      const url = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/validate-invite/${token}`;
      const qrCodeDataUrl = await QRCode.toDataURL(url, {
        errorCorrectionLevel: 'H',
        width: 400,
        margin: 1,
        color: {
          dark: '#000000',
          light: '#ffffff',
        },
      });
      return qrCodeDataUrl;
    } catch (error) {
      this.logger.error('Erro ao gerar QR Code:', error);
      throw error;
    }
  }

  /**
   * O HTML do modelo escolhido: o registo com esse nome, senão o modelo por omissão da base de dados,
   * senão o ficheiro. `key` muda sempre que o modelo é editado (serve de chave de cache).
   */
  async loadTemplate(templateName: string): Promise<{ key: string; html: string }> {
    const template = await this.prisma.invitationTemplate.findUnique({ where: { name: templateName } });
    if (template) return { key: `${template.name}@${template.updatedAt.getTime()}`, html: template.htmlContent };

    this.logger.warn(`Modelo "${templateName}" não encontrado, a usar o modelo por omissão`);
    const fallback = await this.prisma.invitationTemplate.findFirst({ where: { isDefault: true, isActive: true } });
    if (fallback) return { key: `${fallback.name}@${fallback.updatedAt.getTime()}`, html: fallback.htmlContent };

    return { key: `file:${templateName}`, html: await this.readTemplateFile(templateName) };
  }

  private async renderTemplate(templateName: string, data: InvitationPDFData, qrcodeDataUrl: string, ceremonyGoogleMapsLink?: string, receptionGoogleMapsLink?: string): Promise<string> {
    const { html } = await this.loadTemplate(templateName);
    return renderInvitationTemplate(html, data, qrcodeDataUrl, ceremonyGoogleMapsLink, receptionGoogleMapsLink);
  }

  /** Abre uma página no Chromium partilhado, entrega-a a `fn` e fecha-a sempre no fim. */
  async withPage<T>(fn: (page: puppeteer.Page) => Promise<T>): Promise<T> {
    const browser = await this.getBrowser();
    const page = await browser.newPage();
    try {
      return await fn(page);
    } finally {
      await page.close().catch(() => undefined);
    }
  }

  /**
   * Carrega o HTML na página e espera pelos tipos de letra. Se a rede os demorar ou bloquear, não se
   * espera indefinidamente: passado o limite, segue com os tipos de letra de reserva.
   */
  async loadContent(page: puppeteer.Page, html: string): Promise<void> {
    try {
      await page.setContent(html, { waitUntil: 'load', timeout: FONT_LOAD_TIMEOUT_MS });
      await page.evaluate(
        (limit) => Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, limit))]),
        FONT_READY_TIMEOUT_MS,
      );
    } catch {
      this.logger.warn('Os tipos de letra do modelo demoraram demasiado: segue com os de reserva');
    }
  }

  /**
   * Lê <nome>.html da pasta de modelos. O nome vem do utilizador, por isso só aceita nomes simples
   * (sem "/" nem ".."). Se não existir, usa o modelo por omissão.
   */
  private async readTemplateFile(templateName: string): Promise<string> {
    const resolved = this.legacyNames[templateName] ?? templateName;
    const name = TEMPLATE_NAME_PATTERN.test(resolved) ? resolved : InvitationHTMLPDFService.DEFAULT_TEMPLATE;

    try {
      return await fs.readFile(path.join(this.templatesDir, `${name}.html`), 'utf-8');
    } catch {
      return fs.readFile(path.join(this.templatesDir, `${InvitationHTMLPDFService.DEFAULT_TEMPLATE}.html`), 'utf-8');
    }
  }

  /**
   * Um só Chromium para todos os PDFs. Arrancá-lo a cada convite custava a maior parte do tempo
   * (cerca de 9 segundos por convidado); com ele reaproveitado, cada PDF demora uma fração disso.
   */
  private browserPromise: Promise<puppeteer.Browser> | null = null;

  private async getBrowser(): Promise<puppeteer.Browser> {
    if (this.browserPromise) {
      const existing = await this.browserPromise.catch(() => null);
      if (existing && existing.connected) return existing;
      this.browserPromise = null;
    }

    this.logger.log('A iniciar o Chromium para gerar PDFs');
    const launching = puppeteer.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--disable-gpu',
      ],
    });
    this.browserPromise = launching;

    try {
      const browser = await launching;
      // Se o Chromium morrer, o próximo pedido arranca outro
      browser.on('disconnected', () => {
        if (this.browserPromise === launching) this.browserPromise = null;
      });
      return browser;
    } catch (error) {
      this.browserPromise = null;
      throw error;
    }
  }

  async onModuleDestroy() {
    const browser = await this.browserPromise?.catch(() => null);
    await browser?.close().catch(() => undefined);
    this.browserPromise = null;
  }

  /**
   * Gerar PDF do convite usando Puppeteer
   */
  async generateInvitationPDF(
    data: InvitationPDFData,
    token: string,
  ): Promise<Buffer> {
    try {
      const templateName = data.template || 'floral-elegante';

      // 1. Gerar QR Code
      const qrcodeDataUrl = await this.generateQRCodeDataUrl(token);

      // 2. Renderizar HTML com dados
      const html = await this.renderTemplate(
        templateName,
        data,
        qrcodeDataUrl,
        data.ceremonyGoogleMapsLink,
        data.receptionGoogleMapsLink,
      );

      // 3. Gerar PDF numa página própria do Chromium partilhado
      return await this.withPage(async (page) => {
        await this.loadContent(page, html);
        const pdf = await page.pdf({
          format: 'A4',
          printBackground: true,
          margin: { top: 0, right: 0, bottom: 0, left: 0 },
        });
        return Buffer.from(pdf);
      });
    } catch (error) {
      this.logger.error(`Erro ao gerar PDF: ${(error as Error).message}`);
      throw error;
    }
  }
}
