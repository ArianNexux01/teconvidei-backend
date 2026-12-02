import { ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DoorService, formatDoorCode, normalizeDoorCode } from './door.service';

describe('DoorService', () => {
  const owner = { userId: 'u1', email: 'o@x.com', role: 'COUPLE_ADMIN' };
  let prisma: any;
  let access: any;
  let service: DoorService;

  beforeEach(() => {
    prisma = {
      wedding: { findUnique: jest.fn(), update: jest.fn() },
      guest: { findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), updateMany: jest.fn() },
    };
    access = { assertWeddingAccess: jest.fn().mockResolvedValue({ id: 'w1' }) };
    const config: any = { get: () => 'segredo-de-teste' };
    service = new DoorService(prisma, access, new JwtService({}), config);
  });

  it('normaliza e formata o código', () => {
    expect(normalizeDoorCode(' ab3k-9xyz ')).toBe('AB3K9XYZ');
    expect(formatDoorCode('AB3K9XYZ')).toBe('AB3K-9XYZ');
  });

  it('cria o código na primeira leitura e reutiliza-o depois', async () => {
    prisma.wedding.findUnique.mockResolvedValueOnce({ checkInCode: null });
    prisma.wedding.update.mockResolvedValue({});
    const created = await service.getCode(owner, 'w1');
    expect(created.code).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);

    prisma.wedding.findUnique.mockResolvedValueOnce({ checkInCode: 'AB3K9XYZ' });
    await expect(service.getCode(owner, 'w1')).resolves.toEqual({ code: 'AB3K-9XYZ' });
  });

  it('repete a geração se o código colidir com outro casamento', async () => {
    prisma.wedding.update.mockRejectedValueOnce({ code: 'P2002' }).mockResolvedValueOnce({});
    await expect(service.regenerateCode(owner, 'w1')).resolves.toHaveProperty('code');
    expect(prisma.wedding.update).toHaveBeenCalledTimes(2);
  });

  it('recusa códigos desconhecidos ou mal formados', async () => {
    prisma.wedding.findUnique.mockResolvedValue(null);
    await expect(service.login('AAAA-AAAA')).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(service.login('123')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('um código válido dá uma sessão limitada ao casamento', async () => {
    prisma.wedding.findUnique.mockResolvedValue({ id: 'w1', coupleName1: 'A', coupleName2: 'B', weddingDate: null });
    const { accessToken } = await service.login('ab3k-9xyz');
    await expect(service.verifySession(accessToken)).resolves.toEqual({ weddingId: 'w1' });
    expect(prisma.wedding.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { checkInCode: 'AB3K9XYZ' } }));
  });

  it('não aceita um token que não seja do protocolo', async () => {
    const other = await new JwtService({}).signAsync({ sub: 'u1' }, { secret: 'segredo-de-teste' });
    await expect(service.verifySession(other)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('trata o QR Code de outro casamento como desconhecido', async () => {
    prisma.guest.findUnique.mockResolvedValue({ id: 'g1', weddingId: 'outro' });
    await expect(service.getInviteByToken({ weddingId: 'w1' }, 'tok')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.checkInByToken({ weddingId: 'w1' }, 'tok')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('regista a entrada uma só vez', async () => {
    prisma.guest.findFirst.mockResolvedValue({ id: 'g1', firstName: 'Ana', lastName: 'S', invitationValidatedAt: null });
    prisma.guest.updateMany.mockResolvedValue({ count: 1 });
    await expect(service.checkIn({ weddingId: 'w1' }, 'g1')).resolves.toMatchObject({ id: 'g1', validatedBy: 'Protocolo' });

    prisma.guest.findFirst.mockResolvedValue({ id: 'g1', firstName: 'Ana', lastName: 'S', invitationValidatedAt: new Date() });
    await expect(service.checkIn({ weddingId: 'w1' }, 'g1')).rejects.toBeInstanceOf(ConflictException);

    prisma.guest.findFirst.mockResolvedValue({ id: 'g1', firstName: 'Ana', lastName: 'S', invitationValidatedAt: null });
    prisma.guest.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.checkIn({ weddingId: 'w1' }, 'g1')).rejects.toBeInstanceOf(ConflictException);
  });

  it('não regista entrada de um convidado de outro casamento', async () => {
    prisma.guest.findFirst.mockResolvedValue(null);
    await expect(service.checkIn({ weddingId: 'w1' }, 'g9')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.guest.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'g9', weddingId: 'w1' } }));
  });

  it('procura o convidado pelo código curto, só dentro do casamento da sessão', async () => {
    prisma.guest.findUnique.mockResolvedValue({
      id: 'g1', weddingId: 'w1', firstName: 'Ana', lastName: 'S', rsvpStatus: 'ACCEPTED',
      invitationValidatedAt: null, validatedBy: null, table: { name: 'Mesa 1' },
      wedding: { coupleName1: 'A', coupleName2: 'B', weddingDate: null, ceremonyVenue: null, receptionVenue: null },
    });
    const view = await service.getInviteByCode({ weddingId: 'w1' }, 'k7m-29x');
    expect(view.guest).toMatchObject({ id: 'g1', firstName: 'Ana', tableName: 'Mesa 1' });
    expect(prisma.guest.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { weddingId_inviteCode: { weddingId: 'w1', inviteCode: 'K7M29X' } } }),
    );
  });

  it('código curto desconhecido ou mal formado dá 404, sem consultar a base', async () => {
    prisma.guest.findUnique.mockResolvedValue(null);
    await expect(service.getInviteByCode({ weddingId: 'w1' }, 'ZZZ-ZZZ')).rejects.toBeInstanceOf(NotFoundException);
    prisma.guest.findUnique.mockClear();
    await expect(service.getInviteByCode({ weddingId: 'w1' }, '12')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.guest.findUnique).not.toHaveBeenCalled();
  });
});
