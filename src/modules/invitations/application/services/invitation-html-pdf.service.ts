import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as QRCode from 'qrcode';
import * as puppeteer from 'puppeteer';
import { randomBytes } from 'crypto';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';

export interface InvitationPDFData {
  guestName: string;
  coupleName1: string;
  coupleName2: string;
  weddingDate: Date;
  ceremonyTime?: string;
  ceremonyVenue?: string;
  ceremonyAddress?: string;
  ceremonyGoogleMapsLink?: string;
  receptionTime?: string;
  receptionVenue?: string;
  receptionAddress?: string;
  receptionGoogleMapsLink?: string;
  customMessage?: string;
  dressCode?: string;
  template?: string; // floral-elegante, rustico, classico, moderno, botanico
}

@Injectable()
export class InvitationHTMLPDFService {
  private readonly logger = new Logger(InvitationHTMLPDFService.name);
  private readonly templatesDir = path.join(
    __dirname,
    '../templates',
  );

  constructor(private readonly prisma: PrismaService) {}

  // Mapa de templates disponíveis
  private readonly templates = {
    'floral-elegante': 'floral-elegante.html',
    'rustico': 'rustico.html',
    'classico': 'classico.html',
    'moderno': 'moderno.html',
    'botanico': 'botanico.html',
    // Mantém compatibilidade com nomes antigos
    'romantic': 'floral-elegante.html',
    'elegant': 'classico.html',
    'modern': 'moderno.html',
    'minimalist': 'rustico.html',
    'floral': 'botanico.html',
  };

  /**
   * Gerar token único para o convite
   */
  generateInvitationToken(): string {
    return randomBytes(32).toString('hex');
  }

  /**
   * Gerar QR Code como Data URL
   */
  private async generateQRCodeDataUrl(token: string): Promise<string> {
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
   * Formatar data para uso nos templates
   */
  private formatDate(date: Date) {
    const days = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
    const months = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    
    return {
      dayOfWeek: days[date.getDay()],
      dayNumber: date.getDate().toString(),
      monthName: months[date.getMonth()],
      monthYear: `${months[date.getMonth()]} de ${date.getFullYear()}`,
      year: date.getFullYear().toString(),
    };
  }

  /**
   * Obter iniciais do casal para monograma
   */
  private getInitials(name1: string, name2: string): string {
    const initial1 = name1.trim()[0] || '';
    const initial2 = name2.trim()[0] || '';
    return `${initial1}${initial2}`;
  }

  /**
   * Renderizar template HTML com dados
   */
  private async renderTemplate(templateName: string, data: InvitationPDFData, qrcodeDataUrl: string, ceremonyGoogleMapsLink?: string, receptionGoogleMapsLink?: string): Promise<string> {
    try {
      this.logger.log(`📄 Buscando template do banco: ${templateName}`);

      // Buscar template do banco de dados
      const template = await this.prisma.invitationTemplate.findUnique({
        where: { name: templateName },
      });

      if (!template) {
        // Fallback: tentar buscar template padrão
        this.logger.warn(`Template "${templateName}" não encontrado, usando template padrão`);
        const defaultTemplate = await this.prisma.invitationTemplate.findFirst({
          where: { isDefault: true, isActive: true },
        });

        if (!defaultTemplate) {
          // Último fallback: ler do arquivo (compatibilidade)
          this.logger.warn('Nenhum template no banco, usando arquivo');
          const templateFile = this.templates[templateName] || this.templates['floral-elegante'];
          const templatePath = path.join(this.templatesDir, templateFile);
          const fileHtml = await fs.readFile(templatePath, 'utf-8');
          return this.processTemplate(fileHtml, data, qrcodeDataUrl, ceremonyGoogleMapsLink, receptionGoogleMapsLink);
        }

        return this.processTemplate(defaultTemplate.htmlContent, data, qrcodeDataUrl, ceremonyGoogleMapsLink, receptionGoogleMapsLink);
      }

      this.logger.log(`✅ Template "${template.displayName}" encontrado no banco`);

      // Processar HTML do banco de dados
      return this.processTemplate(template.htmlContent, data, qrcodeDataUrl, ceremonyGoogleMapsLink, receptionGoogleMapsLink);

    } catch (error) {
      this.logger.error(`❌ Erro ao renderizar template:`, error);
      throw error;
    }
  }

  /**
   * Processar template com substituições
   */
  private processTemplate(html: string, data: InvitationPDFData, qrcodeDataUrl: string, ceremonyGoogleMapsLink?: string, receptionGoogleMapsLink?: string): string {

      // Preparar dados para substituição
      const dateInfo = this.formatDate(data.weddingDate);
      const rsvpUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/rsvp`;

      // Extrair nomes dos pais (se fornecidos no customMessage ou usar defaults)
      const parent1Name1 = 'Júlio Silva';
      const parent1Name2 = 'Cláudia Santos';
      const parent2Name1 = 'Álvaro Duarte';
      const parent2Name2 = 'Carla Dias';

      // Map de substituições
      const replacements = {
        '{{guestName}}': data.guestName || '',
        '{{coupleName1}}': data.coupleName1 || '',
        '{{coupleName2}}': data.coupleName2 || '',
        '{{initials}}': this.getInitials(data.coupleName1, data.coupleName2),
        '{{dayOfWeek}}': dateInfo.dayOfWeek,
        '{{dayNumber}}': dateInfo.dayNumber,
        '{{monthName}}': dateInfo.monthName,
        '{{monthYear}}': dateInfo.monthYear,
        '{{year}}': dateInfo.year,
        '{{ceremonyTime}}': data.ceremonyTime || '16:00',
        '{{ceremonyVenue}}': data.ceremonyVenue || 'A definir',
        '{{ceremonyAddress}}': data.ceremonyAddress || '',
        '{{ceremonyGoogleMapsLink}}': ceremonyGoogleMapsLink || '#',
        '{{receptionTime}}': data.receptionTime || '19:00',
        '{{receptionVenue}}': data.receptionVenue || 'A definir',
        '{{receptionAddress}}': data.receptionAddress || '',
        '{{receptionGoogleMapsLink}}': receptionGoogleMapsLink || '#',
        '{{customMessage}}': data.customMessage || '',
        '{{dressCode}}': data.dressCode || '',
        '{{qrcodeDataUrl}}': qrcodeDataUrl,
        '{{rsvpUrl}}': rsvpUrl,
        '{{parent1Name1}}': parent1Name1,
        '{{parent1Name2}}': parent1Name2,
        '{{parent2Name1}}': parent2Name1,
        '{{parent2Name2}}': parent2Name2,
      };

      // Substituir todas as variáveis
      for (const [key, value] of Object.entries(replacements)) {
        html = html.replace(new RegExp(key, 'g'), value);
      }

      // Processar condicionais simples ({{#if customMessage}}...{{/if}})
      html = html.replace(/\{\{#if customMessage\}\}([\s\S]*?)\{\{\/if\}\}/g, (_, content) => {
        return data.customMessage ? content : '';
      });

      this.logger.log(`✅ Template processado com sucesso`);
      return html;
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
      
      this.logger.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
      this.logger.log(`📄 Gerando PDF com template HTML: ${templateName}`);
      this.logger.log(`👤 Convidado: ${data.guestName}`);
      this.logger.log(`💑 Casal: ${data.coupleName1} & ${data.coupleName2}`);
      this.logger.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);

      // 1. Gerar QR Code
      const qrcodeDataUrl = await this.generateQRCodeDataUrl(token);

      // 2. Renderizar HTML com dados
      const html = await this.renderTemplate(
        templateName, 
        data, 
        qrcodeDataUrl, 
        data.ceremonyGoogleMapsLink,
        data.receptionGoogleMapsLink
      );

      // 3. Gerar PDF com Puppeteer
      this.logger.log(`🚀 Iniciando Puppeteer...`);
      
      const browser = await puppeteer.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--disable-gpu',
        ],
      });

      const page = await browser.newPage();

      // Configurar conteúdo HTML
      await page.setContent(html, {
        waitUntil: ['networkidle0', 'domcontentloaded'],
      });

      // Gerar PDF
      const pdfUint8Array = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: {
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
        },
      });

      await browser.close();

      // Converter Uint8Array para Buffer
      const pdfBuffer = Buffer.from(pdfUint8Array);

      this.logger.log(`✅ PDF gerado com sucesso! Tamanho: ${pdfBuffer.length} bytes`);
      this.logger.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);

      return pdfBuffer;

    } catch (error) {
      this.logger.error(`❌ Erro ao gerar PDF:`, error);
      throw error;
    }
  }
}

