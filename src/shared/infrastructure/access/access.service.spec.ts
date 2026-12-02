import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AccessService } from './access.service';

describe('AccessService', () => {
  const owner = { userId: 'owner-1', email: 'owner@x.com', role: 'COUPLE_ADMIN' };
  const stranger = { userId: 'other-2', email: 'other@x.com', role: 'COUPLE_ADMIN' };
  const admin = { userId: 'admin-3', email: 'admin@x.com', role: 'ADMIN' };

  let prisma: any;
  let service: AccessService;

  beforeEach(() => {
    prisma = {
      wedding: { findUnique: jest.fn().mockResolvedValue({ id: 'w1', ownerId: 'owner-1' }) },
      guest: { findUnique: jest.fn() },
      table: { findUnique: jest.fn() },
    };
    service = new AccessService(prisma);
  });

  it('permite ao dono aceder ao seu casamento', async () => {
    await expect(service.assertWeddingAccess(owner, 'w1')).resolves.toMatchObject({ id: 'w1' });
  });

  it('permite ao ADMIN aceder a qualquer casamento', async () => {
    await expect(service.assertWeddingAccess(admin, 'w1')).resolves.toBeDefined();
  });

  it('recusa um utilizador que não é o dono (IDOR)', async () => {
    await expect(service.assertWeddingAccess(stranger, 'w1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('devolve 404 se o casamento não existe', async () => {
    prisma.wedding.findUnique.mockResolvedValue(null);
    await expect(service.assertWeddingAccess(owner, 'nope')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('exige weddingId', async () => {
    await expect(service.assertWeddingAccess(owner, undefined as any)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('valida o acesso a um convidado através do casamento a que pertence', async () => {
    prisma.guest.findUnique.mockResolvedValue({ id: 'g1', weddingId: 'w1' });
    await expect(service.assertGuestAccess(owner, 'g1')).resolves.toMatchObject({ id: 'g1' });
    await expect(service.assertGuestAccess(stranger, 'g1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('resolve convidado pelo token e recusa tokens desconhecidos', async () => {
    prisma.guest.findUnique.mockResolvedValueOnce({ id: 'g1', weddingId: 'w1', firstName: 'Ana', lastName: 'Silva', email: null });
    await expect(service.resolveGuestByToken('tok')).resolves.toMatchObject({ id: 'g1' });

    prisma.guest.findUnique.mockResolvedValueOnce(null);
    await expect(service.resolveGuestByToken('invalido')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.resolveGuestByToken('')).rejects.toBeInstanceOf(ForbiddenException);
  });
});
