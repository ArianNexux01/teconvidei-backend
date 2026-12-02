import { BadRequestException, ForbiddenException, HttpException, NotFoundException } from '@nestjs/common';
import { GalleryService } from './gallery.service';

describe('GalleryService (envio pela página pública)', () => {
  const buffer = Buffer.from('img');
  let prisma: any;
  let entitlements: any;
  let media: any;
  let service: GalleryService;

  const wedding = (over: Record<string, unknown> = {}) => ({
    id: 'w1', publicPageEnabled: true, galleryUploadsOpen: true, galleryAutoApprove: false, ...over,
  });

  beforeEach(() => {
    prisma = {
      wedding: { findUnique: jest.fn().mockResolvedValue(wedding()) },
      guest: { findUnique: jest.fn().mockResolvedValue({ firstName: 'Ana', lastName: 'Costa', email: 'a@x.com' }) },
      photo: {
        create: jest.fn().mockImplementation(async () => ({ id: `p${prisma.photo.create.mock.calls.length}` })),
        findMany: jest.fn(),
        count: jest.fn(),
        delete: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    entitlements = { assertCanAddPhoto: jest.fn().mockResolvedValue(undefined) };
    media = {
      saveImage: jest.fn().mockResolvedValue({
        key: 'gallery/w1/a.jpg', thumbKey: 'gallery/w1/a-t.jpg', url: '/media/gallery/w1/a.jpg',
        thumbnailUrl: '/media/gallery/w1/a-t.jpg', size: 100,
      }),
      remove: jest.fn().mockResolvedValue(undefined),
      thumbKeyFor: (key: string) => key.replace(/\.jpg$/, '-t.jpg'),
    };
    service = new GalleryService(prisma, {} as any, entitlements, media);
  });

  it('guarda a foto em nome do convidado e deixa-a por aprovar', async () => {
    const result = await service.uploadForGuest('maria-e-joao', 'k7m-29x', [{ buffer }], ' Que festa! ');

    expect(result).toEqual({ uploaded: 1, pendingApproval: 1 });
    expect(prisma.guest.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { weddingId_inviteCode: { weddingId: 'w1', inviteCode: 'K7M29X' } } }),
    );
    expect(prisma.photo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          weddingId: 'w1', status: 'PENDING_APPROVAL', uploadedBy: 'Ana Costa', caption: 'Que festa!', s3Bucket: 'local',
        }),
      }),
    );
  });

  it('com aprovação automática a foto fica logo visível', async () => {
    prisma.wedding.findUnique.mockResolvedValue(wedding({ galleryAutoApprove: true }));
    const result = await service.uploadForGuest('s', 'K7M29X', [{ buffer }, { buffer }]);
    expect(result).toEqual({ uploaded: 2, pendingApproval: 0 });
    expect(prisma.photo.create.mock.calls.every((c: any[]) => c[0].data.status === 'APPROVED')).toBe(true);
  });

  it('recusa código de convite inválido, sem guardar nada', async () => {
    prisma.guest.findUnique.mockResolvedValue(null);
    await expect(service.uploadForGuest('s', 'ZZZ-ZZZ', [{ buffer }])).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.uploadForGuest('s', '12', [{ buffer }])).rejects.toBeInstanceOf(ForbiddenException);
    expect(media.saveImage).not.toHaveBeenCalled();
  });

  it('página desligada ou inexistente responde 404', async () => {
    prisma.wedding.findUnique.mockResolvedValue(wedding({ publicPageEnabled: false }));
    await expect(service.uploadForGuest('s', 'K7M29X', [{ buffer }])).rejects.toBeInstanceOf(NotFoundException);
    prisma.wedding.findUnique.mockResolvedValue(null);
    await expect(service.uploadForGuest('s', 'K7M29X', [{ buffer }])).rejects.toBeInstanceOf(NotFoundException);
  });

  it('recusa quando o casal fechou o envio de fotos', async () => {
    prisma.wedding.findUnique.mockResolvedValue(wedding({ galleryUploadsOpen: false }));
    await expect(service.uploadForGuest('s', 'K7M29X', [{ buffer }])).rejects.toThrow(/fechado/);
    expect(media.saveImage).not.toHaveBeenCalled();
  });

  it('exige entre 1 e 10 fotos por envio', async () => {
    await expect(service.uploadForGuest('s', 'K7M29X', [])).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.uploadForGuest('s', 'K7M29X', Array(11).fill({ buffer }))).rejects.toBeInstanceOf(BadRequestException);
  });

  it('respeita o limite de fotos do plano e mantém as que já entraram', async () => {
    entitlements.assertCanAddPhoto
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new HttpException('limite', 402));
    await expect(service.uploadForGuest('s', 'K7M29X', [{ buffer }, { buffer }])).rejects.toBeInstanceOf(HttpException);
    expect(prisma.photo.create).toHaveBeenCalledTimes(1);
  });

  it('apaga os ficheiros se o registo na base de dados falhar', async () => {
    prisma.photo.create.mockRejectedValue(new Error('base de dados em baixo'));
    await expect(service.uploadForGuest('s', 'K7M29X', [{ buffer }])).rejects.toThrow('base de dados');
    expect(media.remove).toHaveBeenCalledWith('gallery/w1/a.jpg', 'gallery/w1/a-t.jpg');
  });

  it('só lista fotos aprovadas na página pública', async () => {
    prisma.photo.findMany.mockResolvedValue([]);
    prisma.photo.count.mockResolvedValue(0);
    await service.listApproved('w1', 0, 24);
    expect(prisma.photo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { weddingId: 'w1', status: 'APPROVED' } }),
    );
  });

  it('ao apagar uma foto local apaga os ficheiros; as antigas só com URL não têm ficheiro', async () => {
    const access = { assertPhotoAccess: jest.fn().mockResolvedValue({}) };
    const svc = new GalleryService(prisma, access as any, entitlements, media);
    const user = { userId: 'u', email: 'e', role: 'COUPLE_ADMIN' };

    prisma.photo.delete.mockResolvedValueOnce({ s3Bucket: 'local', s3Key: 'gallery/w1/a.jpg' });
    await svc.delete(user, 'p1');
    expect(media.remove).toHaveBeenCalledWith('gallery/w1/a.jpg', 'gallery/w1/a-t.jpg');

    media.remove.mockClear();
    prisma.photo.delete.mockResolvedValueOnce({ s3Bucket: 'meu-bucket', s3Key: 'x/y.jpg' });
    await svc.delete(user, 'p2');
    expect(media.remove).not.toHaveBeenCalled();
  });
});
