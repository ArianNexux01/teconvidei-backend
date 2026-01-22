import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { InvitationHTMLPDFService } from './invitation-html-pdf.service';
import { NotificationService } from '@modules/notifications/application/services/notification.service';

export interface CreateInvitationDto {
  weddingId: string;
  guestIds: string[];
  type?: 'SAVE_THE_DATE' | 'FORMAL_INVITATION' | 'REMINDER' | 'THANK_YOU';
}

@Injectable()
export class InvitationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pdfService: InvitationHTMLPDFService,
    private readonly notificationService: NotificationService,
  ) {}

  async create(dto: CreateInvitationDto) {
    return this.prisma.invitation.create({
      data: {
        weddingId: dto.weddingId,
        type: dto.type || 'FORMAL_INVITATION',
        status: 'DRAFT',
        guests: {
          connect: dto.guestIds.map((id) => ({ id })),
        },
      },
      include: {
        guests: true,
      },
    });
  }

  async findByWedding(weddingId: string) {
    return this.prisma.invitation.findMany({
      where: { weddingId },
      include: {
        guests: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findByToken(token: string) {
    return this.prisma.invitation.findUnique({
      where: { token },
      include: {
        wedding: true,
        guests: true,
      },
    });
  }

  /**
   * Envia convites com PDF e QR Code para os convidados
   */
  async send(id: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { id },
      include: {
        guests: true,
        wedding: true,
      },
    });

    if (!invitation) {
      throw new NotFoundException('Convite não encontrado');
    }

    // Verificar template selecionado
    const selectedTemplate = (invitation.wedding as any).invitationTemplate || 'romantic';
    console.log(`🎨 Template do casamento: ${selectedTemplate}`);
    console.log(`💑 Casal: ${invitation.wedding.coupleName1} & ${invitation.wedding.coupleName2}`);

    // Processar cada convidado
    for (const guest of invitation.guests) {
      // Gerar token único se não existir
      let token = guest.invitationToken;
      if (!token) {
        token = this.pdfService.generateInvitationToken();
        await this.prisma.guest.update({
          where: { id: guest.id },
          data: { invitationToken: token },
        });
      }

      // Gerar PDF do convite
      const pdfBuffer = await this.pdfService.generateInvitationPDF(
        {
          guestName: `${guest.firstName} ${guest.lastName}`,
          coupleName1: invitation.wedding.coupleName1,
          coupleName2: invitation.wedding.coupleName2,
          weddingDate: invitation.wedding.weddingDate || new Date(),
          ceremonyTime: invitation.wedding.ceremonyTime || undefined,
          ceremonyVenue: invitation.wedding.ceremonyVenue || undefined,
          ceremonyAddress: invitation.wedding.ceremonyAddress || undefined,
          receptionTime: invitation.wedding.receptionTime || undefined,
          receptionVenue: invitation.wedding.receptionVenue || undefined,
          receptionAddress: invitation.wedding.receptionAddress || undefined,
          customMessage: invitation.wedding.customMessage || undefined,
          dressCode: invitation.wedding.dressCode || undefined,
          template: (invitation.wedding as any).invitationTemplate || 'romantic',
        },
        token,
      );

      // Enviar email com PDF anexo
      if (guest.email) {
        await this.notificationService.sendEmail({
          to: guest.email,
          subject: `Convite de Casamento - ${invitation.wedding.coupleName1} & ${invitation.wedding.coupleName2}`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #E91E63; text-align: center;">💕 Você está convidado! 💕</h2>
              <p>Olá, ${guest.firstName}!</p>
              <p>
                Com grande alegria, <strong>${invitation.wedding.coupleName1}</strong> e 
                <strong>${invitation.wedding.coupleName2}</strong> convidam você para celebrar 
                este momento especial!
              </p>
              <p><strong>Data:</strong> ${invitation.wedding.weddingDate?.toLocaleDateString('pt-BR')}</p>
              ${invitation.wedding.ceremonyTime ? `<p><strong>Horário:</strong> ${invitation.wedding.ceremonyTime}</p>` : ''}
              ${invitation.wedding.ceremonyVenue ? `<p><strong>Local:</strong> ${invitation.wedding.ceremonyVenue}</p>` : ''}
              <hr style="border: 1px solid #FCE4EC; margin: 20px 0;" />
              <p style="font-size: 14px; color: #666;">
                Seu convite está anexado a este email em formato PDF. 
                <strong>Apresente o QR Code na entrada do evento.</strong>
              </p>
              <p style="text-align: center; margin-top: 30px;">
                <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/validate-invite/${token}" 
                   style="background-color: #E91E63; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">
                  Confirmar Presença
                </a>
              </p>
              <p style="font-size: 12px; color: #999; text-align: center; margin-top: 40px;">
                Te Convidei - Organize seu casamento
              </p>
            </div>
          `,
          attachments: [
            {
              filename: `convite-${guest.firstName}-${guest.lastName}.pdf`,
              content: pdfBuffer,
              contentType: 'application/pdf',
            },
          ],
        });

        // Atualizar registro do convidado
        await this.prisma.guest.update({
          where: { id: guest.id },
          data: {
            invitationSentAt: new Date(),
          },
        });
      }
    }

    // Marcar convite como enviado
    return this.prisma.invitation.update({
      where: { id },
      data: {
        status: 'SENT',
        sentAt: new Date(),
      },
    });
  }

  async markAsOpened(token: string) {
    return this.prisma.invitation.updateMany({
      where: { token, status: { not: 'RESPONDED' } },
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
   * Valida o token do QR Code e retorna os dados do convidado
   */
  async validateInvitationToken(token: string) {
    console.log('🔍 Validando token:', token);
    console.log('📏 Tamanho do token:', token?.length);
    
    const guest = await this.prisma.guest.findUnique({
      where: { invitationToken: token },
      include: {
        wedding: true,
        table: true,
      },
    });

    console.log('👤 Convidado encontrado?', guest ? `Sim: ${guest.firstName} ${guest.lastName}` : 'Não');

    if (!guest) {
      // Verificar se há algum convidado no banco
      const totalGuests = await this.prisma.guest.count();
      const guestsWithToken = await this.prisma.guest.count({
        where: { invitationToken: { not: null } }
      });
      
      console.log('📊 Total de convidados:', totalGuests);
      console.log('🎫 Convidados com token:', guestsWithToken);
      
      throw new NotFoundException(
        `Convite não encontrado. Token: ${token?.substring(0, 10)}... | Convidados com token no DB: ${guestsWithToken}`
      );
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
   * Marca o convite como validado (check-in na entrada)
   */
  async markAsValidated(token: string, validatedBy: string) {
    const guest = await this.prisma.guest.findUnique({
      where: { invitationToken: token },
    });

    if (!guest) {
      throw new NotFoundException('Convite não encontrado');
    }

    return this.prisma.guest.update({
      where: { id: guest.id },
      data: {
        invitationValidatedAt: new Date(),
        validatedBy,
      },
    });
  }
}

