import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { InvitationService } from './invitation.service';

describe('InvitationService', () => {
  const owner = { userId: 'owner-1', email: 'porteiro@x.com', role: 'COUPLE_ADMIN' };
  const stranger = { userId: 'other-2', email: 'other@x.com', role: 'COUPLE_ADMIN' };
  const TOKEN = 'a'.repeat(64);

  let prisma: any;
  let pdf: any;
  let notifications: any;
  let service: InvitationService;

  beforeEach(() => {
    prisma = {
      wedding: { findUnique: jest.fn().mockResolvedValue({ id: 'w1', ownerId: 'owner-1' }) },
      guest: {
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn(),
        count: jest.fn(),
      },
      invitation: {
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn(),
      },
    };
    pdf = {
      generateInvitationToken: jest.fn().mockReturnValue(TOKEN),
      generateInvitationPDF: jest.fn().mockResolvedValue(Buffer.from('pdf')),
      generateQRCodeDataUrl: jest.fn().mockResolvedValue('data:image/png;base64,QR'),
    };
    notifications = { sendEmail: jest.fn().mockResolvedValue(undefined), sendSMS: jest.fn().mockResolvedValue(undefined) };
    service = new InvitationService(prisma, pdf, notifications, new AccessService(prisma));
  });

  describe('check-in', () => {
    const guest = (validatedAt: Date | null = null) => ({
      id: 'g1', weddingId: 'w1', firstName: 'Ana', lastName: 'Silva',
      invitationValidatedAt: validatedAt, validatedBy: validatedAt ? 'alguem@x.com' : null,
    });

    it('regista o check-in com o email do operador autenticado', async () => {
      prisma.guest.findUnique.mockResolvedValue(guest());
      prisma.guest.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.markAsValidated(owner, TOKEN);

      expect(result.validatedBy).toBe('porteiro@x.com');
      expect(prisma.guest.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'g1', invitationValidatedAt: null } }),
      );
    });

    it('recusa operador que não é dono do casamento', async () => {
      prisma.guest.findUnique.mockResolvedValue(guest());
      await expect(service.markAsValidated(stranger, TOKEN)).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.guest.updateMany).not.toHaveBeenCalled();
    });

    it('recusa segunda entrada com o mesmo convite', async () => {
      prisma.guest.findUnique.mockResolvedValue(guest(new Date()));
      await expect(service.markAsValidated(owner, TOKEN)).rejects.toBeInstanceOf(ConflictException);
    });

    it('recusa se outro check-in ganhou a corrida', async () => {
      prisma.guest.findUnique.mockResolvedValue(guest());
      prisma.guest.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.markAsValidated(owner, TOKEN)).rejects.toBeInstanceOf(ConflictException);
    });

    it('devolve 404 para tokens desconhecidos, sem revelar dados da base', async () => {
      prisma.guest.findUnique.mockResolvedValue(null);
      await expect(service.validateInvitationToken('x')).rejects.toThrow('Convite não encontrado');
    });
  });

  describe('RSVP', () => {
    it('aceita a resposta e marca os convites como respondidos', async () => {
      prisma.guest.findUnique.mockResolvedValue({ id: 'g1' });
      prisma.guest.update.mockResolvedValue({ id: 'g1', rsvpStatus: 'ACCEPTED' });

      await service.respond(TOKEN, { rsvpStatus: 'ACCEPTED', plusOne: true, plusOneName: 'Rui' });

      expect(prisma.guest.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ rsvpStatus: 'ACCEPTED', plusOne: true, plusOneName: 'Rui' }) }),
      );
      expect(prisma.invitation.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ status: 'RESPONDED' }) }),
      );
    });

    it('ao aceitar devolve o passe de entrada com QR Code, código e mesa', async () => {
      prisma.guest.findUnique
        .mockResolvedValueOnce({ id: 'g1', weddingId: 'w1' })
        .mockResolvedValueOnce({ inviteCode: 'K7M29X', table: { name: 'Mesa 4' } });
      prisma.guest.update.mockResolvedValue({ id: 'g1', rsvpStatus: 'ACCEPTED' });

      const result = await service.respond(TOKEN, { rsvpStatus: 'ACCEPTED' });

      expect(result.pass).toEqual({ inviteCode: 'K7M-29X', qrCodeDataUrl: 'data:image/png;base64,QR', table: { name: 'Mesa 4' } });
    });

    it('sem mesa atribuída, o passe vem sem mesa', async () => {
      prisma.guest.findUnique
        .mockResolvedValueOnce({ id: 'g1', weddingId: 'w1' })
        .mockResolvedValueOnce({ inviteCode: 'K7M29X', table: null });
      prisma.guest.update.mockResolvedValue({ id: 'g1', rsvpStatus: 'ACCEPTED' });

      const result = await service.respond(TOKEN, { rsvpStatus: 'ACCEPTED' });

      expect(result.pass?.table).toBeNull();
    });

    it('quem recusa não recebe passe de entrada', async () => {
      prisma.guest.findUnique.mockResolvedValue({ id: 'g1', weddingId: 'w1' });
      prisma.guest.update.mockResolvedValue({ id: 'g1', rsvpStatus: 'DECLINED' });

      const result = await service.respond(TOKEN, { rsvpStatus: 'DECLINED' });

      expect(result.pass).toBeNull();
    });

    it('ao recusar, limpa presença e acompanhante', async () => {
      prisma.guest.findUnique.mockResolvedValue({ id: 'g1' });
      prisma.guest.update.mockResolvedValue({ id: 'g1' });

      await service.respond(TOKEN, { rsvpStatus: 'DECLINED', plusOne: true, plusOneName: 'Rui', attendingCeremony: true });

      const data = prisma.guest.update.mock.calls[0][0].data;
      expect(data).toMatchObject({ rsvpStatus: 'DECLINED', plusOne: false, plusOneName: null, attendingCeremony: false });
    });

    it('não aceita voltar a PENDING', async () => {
      await expect(service.respond(TOKEN, { rsvpStatus: 'PENDING' })).rejects.toBeInstanceOf(BadRequestException);
    });

    it('recusa tokens curtos ou desconhecidos', async () => {
      await expect(service.respond('curto', { rsvpStatus: 'ACCEPTED' })).rejects.toBeInstanceOf(NotFoundException);
      prisma.guest.findUnique.mockResolvedValue(null);
      await expect(service.respond(TOKEN, { rsvpStatus: 'ACCEPTED' })).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('send (início do envio)', () => {
    const withGuests = (guests: any[]) => {
      prisma.invitation.findUnique.mockImplementation(async (args: any) =>
        args.include ? { id: 'i1', weddingId: 'w1', status: 'DRAFT', guests } : { id: 'i1', weddingId: 'w1' },
      );
    };

    let processSend: jest.SpyInstance;
    beforeEach(() => {
      // O processamento em segundo plano é testado à parte
      processSend = jest.spyOn(service, 'processSend').mockResolvedValue(undefined);
    });

    it('reserva o convite, responde logo e lança o processamento em segundo plano', async () => {
      withGuests([{ id: 'g1', email: 'a@x.com' }, { id: 'g2', email: null }]);

      await service.send(owner, 'i1');

      expect(prisma.invitation.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'i1', status: { not: 'SENDING' } },
          data: expect.objectContaining({ status: 'SENDING', sendTotal: 2, sendSent: 0 }),
        }),
      );
      expect(processSend).toHaveBeenCalledWith('i1');
    });

    it('recusa se já estiver a ser enviado (dois cliques ao mesmo tempo)', async () => {
      withGuests([{ id: 'g1', email: 'a@x.com' }]);
      prisma.invitation.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.send(owner, 'i1')).rejects.toBeInstanceOf(ConflictException);
      expect(processSend).not.toHaveBeenCalled();
    });

    it('recusa quando ninguém tem email, sem reservar nada', async () => {
      withGuests([{ id: 'g1', email: null }]);

      await expect(service.send(owner, 'i1')).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.invitation.updateMany).not.toHaveBeenCalled();
    });

    it('recusa quem não é dono do casamento', async () => {
      withGuests([{ id: 'g1', email: 'a@x.com' }]);
      await expect(service.send(stranger, 'i1')).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('processSend (em segundo plano)', () => {
    const wedding = { coupleName1: 'A', coupleName2: 'B', weddingDate: new Date(), invitationTemplate: 'romantic' };
    const load = (guests: any[]) =>
      prisma.invitation.findUnique.mockResolvedValue({ id: 'i1', weddingId: 'w1', guests, wedding });

    const finalStatusUpdates = () =>
      [...prisma.invitation.update.mock.calls, ...prisma.invitation.updateMany.mock.calls].map((c) => c[0]);

    it('não marca como enviado quando todos os envios falham e volta a rascunho com o motivo', async () => {
      load([{ id: 'g1', firstName: 'Ana', lastName: 'S', email: 'a@x.com', invitationToken: TOKEN }]);
      notifications.sendEmail.mockRejectedValue(new Error('smtp down'));

      await service.processSend('i1');

      const draft = finalStatusUpdates().find((u) => u.data?.status === 'DRAFT');
      expect(draft?.data.sendError).toMatch(/Não foi possível enviar/);
      expect(finalStatusUpdates().some((u) => u.data?.status === 'SENT')).toBe(false);
    });

    it('envio parcial: conta enviados, ignorados e falhados, e passa a Enviado', async () => {
      load([
        { id: 'g1', firstName: 'Ana', lastName: 'S', email: 'a@x.com', invitationToken: TOKEN },
        { id: 'g2', firstName: 'Rui', lastName: 'S', email: null, invitationToken: null },
        { id: 'g3', firstName: 'Eva', lastName: 'S', email: 'e@x.com', invitationToken: TOKEN },
      ]);
      notifications.sendEmail.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('caixa cheia'));

      await service.processSend('i1');

      const updates = finalStatusUpdates();
      expect(updates.some((u) => u.data?.sendSkipped === 1)).toBe(true);
      expect(updates.some((u) => u.data?.sendSent?.increment === 1)).toBe(true);
      expect(updates.some((u) => u.data?.sendFailed?.increment === 1)).toBe(true);
      expect(updates.find((u) => u.data?.status === 'SENT')?.where).toEqual({ id: 'i1', status: 'SENDING' });
    });

    it('gera token para quem ainda não tem, mesmo sem email', async () => {
      load([{ id: 'g2', firstName: 'Rui', lastName: 'S', email: null, invitationToken: null }]);

      await service.processSend('i1');

      expect(prisma.guest.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'g2' }, data: { invitationToken: TOKEN } }),
      );
      expect(notifications.sendEmail).not.toHaveBeenCalled();
    });

    describe('código do convite e SMS', () => {
      const guestBase = { firstName: 'Ana', lastName: 'S', invitationToken: TOKEN };

      it('atribui um código novo a quem não tem e reutiliza o de quem já tem', async () => {
        load([
          { id: 'g1', ...guestBase, email: 'a@x.com', phone: null, inviteCode: null },
          { id: 'g2', ...guestBase, email: 'b@x.com', phone: null, inviteCode: 'K7M29X' },
        ]);

        await service.processSend('i1');

        const assigned = prisma.guest.update.mock.calls.filter((c: any[]) => c[0].data.inviteCode);
        expect(assigned).toHaveLength(1);
        expect(assigned[0][0].where).toEqual({ id: 'g1' });
        const pdfCodes = pdf.generateInvitationPDF.mock.calls.map((c: any[]) => c[0].inviteCode);
        expect(pdfCodes[1]).toBe('K7M-29X');
        expect(pdfCodes[0]).toMatch(/^[A-Z0-9]{3}-[A-Z0-9]{3}$/);
      });

      it('envia email e SMS ao mesmo convidado, ambos com o código', async () => {
        load([{ id: 'g1', ...guestBase, email: 'a@x.com', phone: '923 456 789', inviteCode: 'K7M29X' }]);

        await service.processSend('i1');

        const html = notifications.sendEmail.mock.calls[0][0].html;
        expect(html).toContain('K7M-29X');
        // O email abre o envelope do convite e mantém o botão de confirmar
        expect(html).toContain(`/convite/${TOKEN}`);
        expect(html).toContain(`/rsvp/${TOKEN}`);
        const [to, text] = notifications.sendSMS.mock.calls[0];
        expect(to).toBe('+244923456789');
        expect(text).toContain('K7M-29X');
        expect(text).toContain(`/convite/${TOKEN}`);
        expect(text).toMatch(/^[ -~]+$/); // sem acentos: o SMS fica em GSM-7
      });

      it('quem só tem telemóvel recebe SMS, sem PDF, e conta como enviado', async () => {
        load([{ id: 'g1', ...guestBase, email: null, phone: '923456789', inviteCode: 'K7M29X' }]);

        await service.processSend('i1');

        expect(pdf.generateInvitationPDF).not.toHaveBeenCalled();
        expect(notifications.sendEmail).not.toHaveBeenCalled();
        expect(notifications.sendSMS).toHaveBeenCalledTimes(1);
        const updates = finalStatusUpdates();
        expect(updates.some((u) => u.data?.sendSent?.increment === 1)).toBe(true);
        expect(updates.find((u) => u.data?.status === 'SENT')).toBeDefined();
      });

      it('se o SMS falhar mas o email chegar, o convidado conta como enviado', async () => {
        load([{ id: 'g1', ...guestBase, email: 'a@x.com', phone: '923456789', inviteCode: 'K7M29X' }]);
        notifications.sendSMS.mockRejectedValue(new Error('SMS não configurado'));

        await service.processSend('i1');

        const updates = finalStatusUpdates();
        expect(updates.some((u) => u.data?.sendSent?.increment === 1)).toBe(true);
        expect(updates.some((u) => u.data?.sendFailed?.increment === 1)).toBe(false);
      });

      it('se só houver SMS e este falhar, conta como falhado e volta a rascunho', async () => {
        load([{ id: 'g1', ...guestBase, email: null, phone: '923456789', inviteCode: 'K7M29X' }]);
        notifications.sendSMS.mockRejectedValue(new Error('SMS não configurado'));

        await service.processSend('i1');

        const updates = finalStatusUpdates();
        expect(updates.some((u) => u.data?.sendFailed?.increment === 1)).toBe(true);
        expect(updates.find((u) => u.data?.status === 'DRAFT')?.data.sendError).toMatch(/Não foi possível enviar/);
      });

      it('um telefone inválido é ignorado', async () => {
        load([{ id: 'g1', ...guestBase, email: null, phone: 'abc', inviteCode: 'K7M29X' }]);

        await service.processSend('i1');

        expect(notifications.sendSMS).not.toHaveBeenCalled();
        expect(finalStatusUpdates().some((u) => u.data?.sendSkipped === 1)).toBe(true);
      });
    });

    it('escapa HTML nos nomes usados no email', async () => {
      load([{ id: 'g1', firstName: '<img src=x onerror=alert(1)>', lastName: 'S', email: 'a@x.com', invitationToken: TOKEN }]);

      await service.processSend('i1');

      const html: string = notifications.sendEmail.mock.calls[0][0].html;
      expect(html).not.toContain('<img src=x');
      expect(html).toContain('&lt;img');
    });

    it('um erro inesperado nunca deixa o convite preso em "A enviar"', async () => {
      prisma.invitation.findUnique.mockRejectedValue(new Error('base de dados em baixo'));

      await service.processSend('i1');

      expect(prisma.invitation.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'i1', status: 'SENDING' }, data: expect.objectContaining({ status: 'DRAFT' }) }),
      );
    });

    it('limita a concorrência: nunca mais de 3 convites em simultâneo', async () => {
      const guests = Array.from({ length: 8 }, (_, i) => ({
        id: `g${i}`, firstName: 'N', lastName: 'S', email: `n${i}@x.com`, invitationToken: TOKEN,
      }));
      load(guests);

      let running = 0;
      let peak = 0;
      pdf.generateInvitationPDF.mockImplementation(async () => {
        running++;
        peak = Math.max(peak, running);
        await new Promise((r) => setTimeout(r, 5));
        running--;
        return Buffer.from('pdf');
      });

      await service.processSend('i1');

      expect(peak).toBeLessThanOrEqual(3);
      expect(notifications.sendEmail).toHaveBeenCalledTimes(8);
    });
  });

  describe('onModuleInit', () => {
    it('envios interrompidos por um reinício voltam a rascunho', async () => {
      prisma.invitation.updateMany.mockResolvedValue({ count: 2 });
      await service.onModuleInit();
      expect(prisma.invitation.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { status: 'SENDING' }, data: expect.objectContaining({ status: 'DRAFT' }) }),
      );
    });
  });

  describe('create', () => {
    it('recusa convidados de outro casamento', async () => {
      prisma.guest.count.mockResolvedValue(1);
      await expect(service.create(owner, { weddingId: 'w1', guestIds: ['g1', 'g2'] })).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
