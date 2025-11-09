import { Injectable } from '@nestjs/common';
import * as PDFDocument from 'pdfkit';
import * as QRCode from 'qrcode';
import { randomBytes } from 'crypto';
import { INVITATION_TEMPLATES, InvitationTemplateRenderer } from './invitation-pdf-templates';

export interface InvitationPDFData {
  guestName: string;
  coupleName1: string;
  coupleName2: string;
  weddingDate: Date;
  ceremonyTime?: string;
  ceremonyVenue?: string;
  ceremonyAddress?: string;
  receptionTime?: string;
  receptionVenue?: string;
  receptionAddress?: string;
  customMessage?: string;
  dressCode?: string;
  template?: string; // romantic, elegant, modern, minimalist, floral
}

@Injectable()
export class InvitationPDFService {
  /**
   * Gera um token único para o convite
   */
  generateInvitationToken(): string {
    return randomBytes(32).toString('hex');
  }

  /**
   * Gera o QR Code como base64
   */
  async generateQRCode(token: string): Promise<string> {
    const validationUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/validate-invite/${token}`;
    return await QRCode.toDataURL(validationUrl, {
      errorCorrectionLevel: 'H',
      type: 'image/png',
      width: 200,
      margin: 2,
    });
  }

  /**
   * Gera o PDF do convite com o template selecionado
   */
  async generateInvitationPDF(
    data: InvitationPDFData,
    token: string,
  ): Promise<Buffer> {
    return new Promise(async (resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margins: { top: 50, bottom: 50, left: 50, right: 50 },
        });

        const chunks: Buffer[] = [];
        doc.on('data', (chunk) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        // Selecionar template
        const templateName = data.template || 'romantic';
        const template = INVITATION_TEMPLATES[templateName] || INVITATION_TEMPLATES.romantic;
        
        // Log para debug
        console.log(`📄 Gerando PDF com template: ${template.name} (${templateName})`);
        console.log(`🎨 Cores: ${JSON.stringify(template.colors)}`);
        
        const renderer = new InvitationTemplateRenderer(doc, template);

        // Gerar QR Code
        const qrCodeDataUrl = await this.generateQRCode(token);
        const qrCodeBuffer = Buffer.from(
          qrCodeDataUrl.split(',')[1],
          'base64',
        );

        // ===== RENDERIZAR O CONVITE =====

        // 1. Header decorativo
        renderer.drawHeader();

        // 2. Ícone (se aplicável)
        if (template.fontStyle !== 'modern') {
          renderer.drawHeartIcon(0, 40, 40);
        }

        // 3. Título "Você está convidado!"
        const titleY = template.headerStyle === 'ornamental' ? 90 : 70;
        renderer.drawTitle('Você está convidado!', titleY);

        // 4. Nome do casal
        doc.moveDown(2.5);
        const coupleY = doc.y;
        renderer.drawCoupleNames(data.coupleName1, data.coupleName2, coupleY);

        // 5. Linha divisória
        doc.moveDown(1);
        renderer.drawDivider(doc.y);

        // 6. Nome do convidado
        doc.moveDown(2);
        doc
          .fontSize(16)
          .fillColor(template.colors.text)
          .font('Helvetica')
          .text(`Querido(a) ${data.guestName},`, {
            align: 'center',
          });

        // 7. Mensagem personalizada
        doc.moveDown(1);
        const message =
          data.customMessage ||
          'Com grande alegria, convidamos você para celebrar conosco este momento especial!';
        
        doc
          .fontSize(13)
          .fillColor(template.colors.text)
          .font('Helvetica')
          .text(message, {
            align: 'center',
            width: doc.page.width - 120,
          });

        // 8. Data do casamento
        doc.moveDown(2);
        doc
          .fontSize(18)
          .fillColor(template.colors.primary)
          .font('Helvetica-Bold')
          .text(
            data.weddingDate.toLocaleDateString('pt-BR', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            }),
            {
              align: 'center',
            },
          );

        doc.moveDown(2);
        let currentY = doc.y;

        // 9. Cerimônia
        if (data.ceremonyVenue) {
          const ceremonyContent: string[] = [];
          if (data.ceremonyTime) {
            ceremonyContent.push(data.ceremonyTime);
          }
          ceremonyContent.push(data.ceremonyVenue);
          if (data.ceremonyAddress) {
            ceremonyContent.push(data.ceremonyAddress);
          }

          currentY = renderer.drawInfoSection(
            '💒',
            'Cerimônia',
            ceremonyContent,
            currentY,
          );
          currentY += 10;
        }

        // 10. Recepção
        if (data.receptionVenue) {
          const receptionContent: string[] = [];
          if (data.receptionTime) {
            receptionContent.push(data.receptionTime);
          }
          receptionContent.push(data.receptionVenue);
          if (data.receptionAddress) {
            receptionContent.push(data.receptionAddress);
          }

          currentY = renderer.drawInfoSection(
            '🥂',
            'Recepção',
            receptionContent,
            currentY,
          );
          currentY += 10;
        }

        // 11. Dress code
        if (data.dressCode) {
          doc.y = currentY;
          doc
            .fontSize(14)
            .fillColor(template.colors.text)
            .font('Helvetica-Oblique')
            .text(`Traje: ${data.dressCode}`, {
              align: 'center',
            });
          currentY = doc.y + 15;
        }

        // 12. Divisória antes do QR Code
        doc.y = currentY + 10;
        renderer.drawDivider(doc.y);

        // 13. QR Code
        doc.moveDown(2);
        doc
          .fontSize(14)
          .fillColor(template.colors.primary)
          .font('Helvetica-Bold')
          .text('Seu convite digital:', {align: 'center'});

        doc
          .moveDown(0.3)
          .fontSize(11)
          .fillColor(template.colors.text)
          .font('Helvetica')
          .text('Apresente este QR Code na entrada', {
            align: 'center',
          });

        // Centralizar QR Code
        const qrSize = 160;
        const qrX = (doc.page.width - qrSize) / 2;
        const qrY = doc.y + 15;

        // Box decorativo ao redor do QR Code
        doc
          .roundedRect(qrX - 10, qrY - 10, qrSize + 20, qrSize + 20, 5)
          .strokeColor(template.colors.accent)
          .lineWidth(2)
          .stroke();

        doc.image(qrCodeBuffer, qrX, qrY, {
          width: qrSize,
          height: qrSize,
        });

        // 14. Footer
        renderer.drawFooter();

        doc.end();
      } catch (error) {
        reject(error);
      }
    });
  }
}
