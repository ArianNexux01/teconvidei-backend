import { HttpException } from '@nestjs/common';
import { EntitlementsService } from './entitlements.service';

describe('EntitlementsService', () => {
  let prisma: any;
  let plans: any;
  let service: EntitlementsService;

  const setup = (plan: any, guests: number, photos = 0) => {
    prisma.wedding.findUnique.mockResolvedValue({ plan, planActivatedAt: null });
    prisma.guest.count.mockResolvedValue(guests);
    prisma.photo.count.mockResolvedValue(photos);
  };

  beforeEach(() => {
    prisma = {
      wedding: { findUnique: jest.fn() },
      guest: { count: jest.fn() },
      photo: { count: jest.fn() },
      printOrder: { aggregate: jest.fn().mockResolvedValue({ _sum: { creditsUsed: null } }) },
    };
    plans = { getFreePlan: jest.fn().mockResolvedValue({ code: 'FREE', name: 'Gratuito', priceKz: 0, features: [], maxGuests: 50, maxPhotos: 20 }) };
    service = new EntitlementsService(prisma, plans);
  });

  it('sem plano pago aplica os limites do plano gratuito', async () => {
    setup(null, 10);
    const result = await service.getForWedding('w1');
    expect(result.plan.code).toBe('FREE');
    expect(result.limits.maxGuests).toBe(50);
  });

  it('permite adicionar até ao limite exato', async () => {
    setup(null, 49);
    await expect(service.assertCanAddGuests('w1', 1)).resolves.toBeUndefined();
  });

  it('devolve 402 com o código PLAN_LIMIT_REACHED ao passar o limite', async () => {
    setup(null, 50);
    const error: any = await service.assertCanAddGuests('w1', 1).catch((e) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect(error.getStatus()).toBe(402);
    expect(error.getResponse()).toMatchObject({ error: 'PLAN_LIMIT_REACHED', max: 50, used: 50 });
  });

  it('importação em massa é recusada se ultrapassar o limite', async () => {
    setup(null, 40);
    await expect(service.assertCanAddGuests('w1', 20)).rejects.toBeInstanceOf(HttpException);
  });

  it('plano com limite null é ilimitado', async () => {
    setup({ code: 'COMPLETE', name: 'Completo', priceKz: 35000, features: [], maxGuests: null, maxPhotos: null }, 100000, 100000);
    await expect(service.assertCanAddGuests('w1', 5000)).resolves.toBeUndefined();
    await expect(service.assertCanAddPhoto('w1')).resolves.toBeUndefined();
  });

  it('limita as fotos pelo plano', async () => {
    setup(null, 0, 20);
    await expect(service.assertCanAddPhoto('w1')).rejects.toBeInstanceOf(HttpException);
  });
});
