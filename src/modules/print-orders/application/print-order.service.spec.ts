import { BadRequestException, ConflictException } from '@nestjs/common';
import { PrintOrderService } from './print-order.service';

describe('PrintOrderService', () => {
  const user: any = { userId: 'u1', role: 'COUPLE_ADMIN' };
  const access: any = { assertWeddingAccess: jest.fn().mockResolvedValue({ id: 'w1' }) };
  let prisma: any;
  let prices: any;
  let entitlements: any;
  let service: PrintOrderService;

  const dto = (over: any = {}): any => ({
    weddingId: 'w1',
    guestIds: ['g1', 'g2', 'g3'],
    deliveryMethod: 'PICKUP',
    recipientName: 'Ana',
    recipientPhone: '923456789',
    ...over,
  });

  beforeEach(() => {
    prisma = {
      guest: { findMany: jest.fn().mockResolvedValue([{ id: 'g1' }, { id: 'g2' }, { id: 'g3' }]) },
      wedding: { findUnique: jest.fn().mockResolvedValue({ invitationTemplate: 'blush' }) },
      printOrder: {
        create: jest.fn().mockImplementation(async ({ data }: any) => ({ id: 'o1', ...data })),
        findUnique: jest.fn(),
        update: jest.fn().mockImplementation(async ({ data }: any) => data),
        updateMany: jest.fn(),
      },
    };
    prisma.$transaction = jest.fn((fn: any) => fn(prisma));
    prices = { get: jest.fn().mockResolvedValue({ printedInvitePriceKz: 1000 }) };
    entitlements = { printCreditsAvailable: jest.fn().mockResolvedValue(0) };
    service = new PrintOrderService(prisma, access, {} as any, {} as any, prices, entitlements, {} as any);
  });

  it('cobra 1 000 Kz por convite e grava o preço na encomenda', async () => {
    const order = await service.create(user, dto());
    expect(order).toEqual(expect.objectContaining({ quantity: 3, unitPriceKz: 1000, totalKz: 3000, template: 'blush' }));
  });

  it('o preço por unidade é o que o admin definiu', async () => {
    prices.get.mockResolvedValue({ printedInvitePriceKz: 1500 });
    const order = await service.create(user, dto());
    expect(order.totalKz).toBe(4500);
  });

  it('usa primeiro os convites incluídos no pacote e cobra só os restantes', async () => {
    entitlements.printCreditsAvailable.mockResolvedValue(2);
    const order = await service.create(user, dto());
    expect(order).toEqual(expect.objectContaining({ creditsUsed: 2, totalKz: 1000, status: 'PENDING_PAYMENT' }));
  });

  it('coberta toda pelo pacote, a encomenda vai logo para a produção', async () => {
    entitlements.printCreditsAvailable.mockResolvedValue(10);
    const order = await service.create(user, dto());
    expect(order).toEqual(expect.objectContaining({ creditsUsed: 3, totalKz: 0, status: 'PAID' }));
    expect(order.paidAt).toBeInstanceOf(Date);
  });

  it('entrega ao domicílio exige morada', async () => {
    await expect(service.create(user, dto({ deliveryMethod: 'DELIVERY' }))).rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa convidados de outro evento', async () => {
    prisma.guest.findMany.mockResolvedValue([{ id: 'g1' }]);
    await expect(service.create(user, dto())).rejects.toBeInstanceOf(BadRequestException);
  });

  it('o cliente não cancela uma encomenda já paga', async () => {
    prisma.printOrder.findUnique.mockResolvedValue({ id: 'o1', weddingId: 'w1', status: 'PAID' });
    prisma.printOrder.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.cancel(user, 'o1')).rejects.toBeInstanceOf(ConflictException);
  });

  it('a produção não avança uma encomenda por pagar', async () => {
    prisma.printOrder.findUnique.mockResolvedValue({ id: 'o1', status: 'PENDING_PAYMENT' });
    await expect(service.updateStatus('o1', { status: 'IN_PRODUCTION' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('marcar como entregue regista a data', async () => {
    prisma.printOrder.findUnique.mockResolvedValue({ id: 'o1', status: 'READY', adminNote: null, deliveredAt: null });
    const updated = await service.updateStatus('o1', { status: 'DELIVERED' });
    expect(updated.deliveredAt).toBeInstanceOf(Date);
  });
});
