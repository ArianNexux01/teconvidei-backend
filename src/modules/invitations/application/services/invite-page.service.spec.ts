import { NotFoundException } from '@nestjs/common';
import { INVITE_THEME_WAIT_MS, InvitePageService } from './invite-page.service';

describe('InvitePageService', () => {
  let prisma: any;
  let themes: any;
  let service: InvitePageService;
  const TOKEN = 'a'.repeat(32);

  const guest = (wedding: Record<string, unknown> = {}) => ({
    id: 'g1',
    firstName: 'Ana',
    lastName: 'Costa',
    rsvpStatus: 'PENDING',
    plusOne: false,
    plusOneName: null,
    wedding: {
      slug: 'maria-e-joao',
      publicPageEnabled: true,
      invitationTemplate: 'peonias',
      coupleName1: 'Maria',
      coupleName2: 'Joao',
      customMessage: 'Venha celebrar connosco.',
      ...wedding,
    },
  });

  beforeEach(() => {
    prisma = {
      guest: { findUnique: jest.fn().mockResolvedValue(guest()) },
      invitation: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    themes = { getTheme: jest.fn().mockResolvedValue(null) };
    service = new InvitePageService(prisma, themes);
  });

  it('um token curto ou desconhecido responde 404', async () => {
    await expect(service.getInvite('curto')).rejects.toBeInstanceOf(NotFoundException);
    prisma.guest.findUnique.mockResolvedValue(null);
    await expect(service.getInvite(TOKEN)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('devolve o convite sem campos internos nem o nome do modelo', async () => {
    themes.getTheme.mockResolvedValue({ theme: { isDark: false }, backdrop: Buffer.from('jpg'), version: 'v1' });

    const invite: any = await service.getInvite(TOKEN);

    expect(invite.guest).toEqual({ firstName: 'Ana', lastName: 'Costa', rsvpStatus: 'PENDING', plusOne: false, plusOneName: null });
    expect(invite.wedding.coupleName1).toBe('Maria');
    expect(invite.wedding.siteSlug).toBe('maria-e-joao');
    expect(invite.theme).toEqual({ isDark: false, backdropVersion: 'v1' });
    for (const hidden of ['id', 'slug', 'publicPageEnabled', 'invitationTemplate']) {
      expect(invite.wedding).not.toHaveProperty(hidden);
    }
    expect(invite.guest).not.toHaveProperty('id');
    expect(JSON.stringify(invite)).not.toContain('peonias');
  });

  it('só pede ao Prisma os campos que a página mostra', async () => {
    await service.getInvite(TOKEN);
    const { select } = prisma.guest.findUnique.mock.calls[0][0];
    for (const secret of ['email', 'phone', 'inviteCode', 'invitationToken']) expect(select).not.toHaveProperty(secret);
    for (const secret of ['ownerId', 'checkInCode', 'planId', 'guests']) expect(select.wedding.select).not.toHaveProperty(secret);
  });

  it('o site do casamento só aparece se a página pública estiver ligada', async () => {
    prisma.guest.findUnique.mockResolvedValue(guest({ publicPageEnabled: false }));
    expect(((await service.getInvite(TOKEN)) as any).wedding.siteSlug).toBeNull();
  });

  it('abrir o envelope marca os convites enviados como abertos', async () => {
    await service.getInvite(TOKEN);
    expect(prisma.invitation.updateMany).toHaveBeenCalledWith({
      where: { guests: { some: { id: 'g1' } }, status: { in: ['SENT', 'DELIVERED'] } },
      data: { status: 'OPENED', openedAt: expect.any(Date) },
    });
  });

  it('se o estilo falhar ou demorar, o convite abre na mesma com o estilo da casa', async () => {
    themes.getTheme.mockRejectedValue(new Error('chromium morreu'));
    expect(((await service.getInvite(TOKEN)) as any).theme).toBeNull();

    jest.useFakeTimers();
    try {
      themes.getTheme.mockReturnValue(new Promise(() => undefined));
      const pending = service.getInvite(TOKEN);
      await jest.advanceTimersByTimeAsync(INVITE_THEME_WAIT_MS);
      expect(((await pending) as any).theme).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('a arte de fundo vem do modelo do casamento do convidado', async () => {
    themes.getTheme.mockResolvedValue({ theme: {}, backdrop: Buffer.from('jpg'), version: 'v1' });
    expect((await service.getBackdrop(TOKEN))?.toString()).toBe('jpg');
    expect(themes.getTheme).toHaveBeenCalledWith('peonias');
    themes.getTheme.mockResolvedValue(null);
    expect(await service.getBackdrop(TOKEN)).toBeNull();
  });
});
