import { NotFoundException } from '@nestjs/common';
import { PublicEventService, THEME_WAIT_MS } from './public-event.service';

describe('PublicEventService', () => {
  let prisma: any;
  let gallery: any;
  let themes: any;
  let service: PublicEventService;

  const wedding = (over: Record<string, unknown> = {}) => ({
    id: 'w1', slug: 'maria-e-joao', coupleName1: 'Maria', coupleName2: 'Joao', publicPageEnabled: true,
    galleryUploadsOpen: true, galleryAutoApprove: false, story: 'Conhecemo-nos em Luanda.', ...over,
  });

  beforeEach(() => {
    prisma = { wedding: { findUnique: jest.fn().mockResolvedValue(wedding()) } };
    gallery = { listApproved: jest.fn().mockResolvedValue({ photos: [{ id: 'p1' }], total: 1 }) };
    themes = { getTheme: jest.fn().mockResolvedValue(null) };
    service = new PublicEventService(prisma, gallery, themes);
  });

  it('com a página desligada responde 404, como se não existisse', async () => {
    prisma.wedding.findUnique.mockResolvedValue(wedding({ publicPageEnabled: false }));
    await expect(service.getEvent('maria-e-joao')).rejects.toBeInstanceOf(NotFoundException);
    prisma.wedding.findUnique.mockResolvedValue(null);
    await expect(service.getEvent('nao-existe')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('devolve o evento com a galeria e sem campos internos', async () => {
    const event: any = await service.getEvent('maria-e-joao');

    expect(event.coupleName1).toBe('Maria');
    expect(event.gallery).toEqual({ uploadsOpen: true, moderated: true, total: 1, photos: [{ id: 'p1' }] });
    for (const hidden of ['id', 'publicPageEnabled', 'galleryAutoApprove', 'ownerId', 'checkInCode', 'invitationTemplate']) {
      expect(event).not.toHaveProperty(hidden);
    }
  });

  it('só pede ao Prisma os campos públicos, um a um', async () => {
    await service.getEvent('maria-e-joao');
    const { select } = prisma.wedding.findUnique.mock.calls[0][0];
    for (const secret of ['ownerId', 'checkInCode', 'planId', 'status', 'guests']) {
      expect(select).not.toHaveProperty(secret);
    }
  });

  it('limita o tamanho da página de fotos', async () => {
    await service.getPhotos('maria-e-joao', 2, 5000);
    expect(gallery.listApproved).toHaveBeenCalledWith('w1', 60, 60);
    await service.getPhotos('maria-e-joao', -3, 0);
    expect(gallery.listApproved).toHaveBeenLastCalledWith('w1', 0, 1);
  });

  it('junta o estilo do convite escolhido, sem revelar o nome do modelo', async () => {
    prisma.wedding.findUnique.mockResolvedValue(wedding({ invitationTemplate: 'noturno' }));
    themes.getTheme.mockResolvedValue({ theme: { background: 'rgb(11, 19, 48)', isDark: true }, backdrop: Buffer.from('jpg'), version: 'abc123' });

    const event: any = await service.getEvent('maria-e-joao');

    expect(themes.getTheme).toHaveBeenCalledWith('noturno');
    expect(event.theme).toEqual({ background: 'rgb(11, 19, 48)', isDark: true, backdropVersion: 'abc123' });
    expect(JSON.stringify(event)).not.toContain('noturno');
  });

  it('se o estilo falhar ou demorar, a página sai na mesma com o estilo da casa', async () => {
    themes.getTheme.mockRejectedValue(new Error('chromium morreu'));
    expect((await service.getEvent('maria-e-joao') as any).theme).toBeNull();

    jest.useFakeTimers();
    try {
      themes.getTheme.mockReturnValue(new Promise(() => undefined));
      const pending = service.getEvent('maria-e-joao');
      await jest.advanceTimersByTimeAsync(THEME_WAIT_MS);
      expect((await pending as any).theme).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('a arte de fundo só existe para eventos publicados', async () => {
    themes.getTheme.mockResolvedValue({ theme: {}, backdrop: Buffer.from('jpg'), version: 'v' });
    expect(await service.getBackdrop('maria-e-joao')).toEqual(Buffer.from('jpg'));
    prisma.wedding.findUnique.mockResolvedValue(wedding({ publicPageEnabled: false }));
    await expect(service.getBackdrop('maria-e-joao')).rejects.toBeInstanceOf(NotFoundException);
  });
});
