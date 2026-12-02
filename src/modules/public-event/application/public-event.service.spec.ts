import { NotFoundException } from '@nestjs/common';
import { PublicEventService } from './public-event.service';

describe('PublicEventService', () => {
  let prisma: any;
  let gallery: any;
  let service: PublicEventService;

  const wedding = (over: Record<string, unknown> = {}) => ({
    id: 'w1', slug: 'maria-e-joao', coupleName1: 'Maria', coupleName2: 'Joao', publicPageEnabled: true,
    galleryUploadsOpen: true, galleryAutoApprove: false, story: 'Conhecemo-nos em Luanda.', ...over,
  });

  beforeEach(() => {
    prisma = { wedding: { findUnique: jest.fn().mockResolvedValue(wedding()) } };
    gallery = { listApproved: jest.fn().mockResolvedValue({ photos: [{ id: 'p1' }], total: 1 }) };
    service = new PublicEventService(prisma, gallery);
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
    for (const hidden of ['id', 'publicPageEnabled', 'galleryAutoApprove', 'ownerId', 'checkInCode']) {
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
});
