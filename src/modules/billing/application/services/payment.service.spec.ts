import { BadRequestException, ConflictException, ForbiddenException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { PaymentService } from './payment.service';

const SECRET = 'whsec_teste';
const sign = (body: string, secret = SECRET) => 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');

describe('PaymentService', () => {
  const owner = { userId: 'u1', email: 'a@x.com', role: 'COUPLE_ADMIN' };
  const stranger = { userId: 'u2', email: 'b@x.com', role: 'COUPLE_ADMIN' };

  let prisma: any;
  let eterim: any;
  let config: any;
  let plans: any;
  let service: PaymentService;

  const essential = { id: 'plan-e', code: 'ESSENTIAL', name: 'Essencial', priceKz: 15000 };
  const complete = { id: 'plan-c', code: 'COMPLETE', name: 'Completo', priceKz: 35000 };

  const pendingPayment = (over: any = {}) => ({
    id: 'p1', userId: 'u1', weddingId: 'w1', planId: 'plan-e', transactionId: 'tx1',
    status: 'PENDING', amountKz: 15000, method: 'GPO', simulated: false, plan: essential, ...over,
  });

  beforeEach(() => {
    prisma = {
      wedding: { findUnique: jest.fn().mockResolvedValue({ id: 'w1', ownerId: 'u1', plan: null }), update: jest.fn() },
      payment: {
        findUnique: jest.fn(),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }: any) => ({ id: 'p1', ...data })),
        updateMany: jest.fn(),
      },
    };
    prisma.$transaction = jest.fn((fn: any) => fn(prisma));

    eterim = {
      available: true,
      simulate: false,
      configured: true,
      createTransaction: jest.fn().mockResolvedValue({
        id: 'tx1', status: 'pending', amountKz: 15000, paymentUrl: 'https://eterim.vero.ao/pagar/tx1',
        referenceEntity: null, referenceNumber: null, expiresAt: '2030-01-01T00:00:00.000Z',
      }),
      getTransaction: jest.fn(),
    };
    config = { get: jest.fn((k: string) => ({ ETERIM_WEBHOOK_SECRET: SECRET, FRONTEND_URL: 'http://localhost:3000' } as any)[k]) };
    plans = { findActiveByCode: jest.fn().mockResolvedValue(essential) };

    service = new PaymentService(prisma, new AccessService(prisma), plans, eterim, config);
  });

  describe('checkout', () => {
    const dto: any = { weddingId: 'w1', planCode: 'ESSENTIAL', method: 'GPO', phone: '923456789' };

    it('cria a transação na Eterim e guarda o id logo a seguir', async () => {
      const result = await service.checkout(owner, dto);

      expect(eterim.createTransaction).toHaveBeenCalledWith(expect.objectContaining({ method: 'GPO', amount: 15000 }));
      expect(prisma.payment.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ transactionId: 'tx1', amountKz: 15000, status: 'PENDING' }) }),
      );
      expect(result.paymentUrl).toContain('/pagar/tx1');
    });

    it('recusa quem não é dono do casamento', async () => {
      await expect(service.checkout(stranger, dto)).rejects.toBeInstanceOf(ForbiddenException);
      expect(eterim.createTransaction).not.toHaveBeenCalled();
    });

    it('recusa o plano gratuito e planos inexistentes', async () => {
      plans.findActiveByCode.mockResolvedValue({ ...essential, priceKz: 0 });
      await expect(service.checkout(owner, dto)).rejects.toBeInstanceOf(BadRequestException);
      plans.findActiveByCode.mockResolvedValue(null);
      await expect(service.checkout(owner, dto)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('recusa comprar um plano igual ou inferior ao atual', async () => {
      prisma.wedding.findUnique.mockImplementation(async (args: any) =>
        args.select?.ownerId ? { id: 'w1', ownerId: 'u1' } : { id: 'w1', plan: { priceKz: 35000 } },
      );
      await expect(service.checkout(owner, dto)).rejects.toBeInstanceOf(ConflictException);
    });

    it('upgrade: só cobra a diferença para o plano atual', async () => {
      prisma.wedding.findUnique.mockImplementation(async (args: any) =>
        args.select?.ownerId ? { id: 'w1', ownerId: 'u1' } : { id: 'w1', plan: { priceKz: 15000 } },
      );
      plans.findActiveByCode.mockResolvedValue(complete);
      await service.checkout(owner, dto);
      expect(eterim.createTransaction).toHaveBeenCalledWith(expect.objectContaining({ amount: 20000 }));
    });

    it('reutiliza um pagamento pendente em vez de criar outro (duplo clique)', async () => {
      prisma.payment.findFirst.mockResolvedValue(pendingPayment());
      await service.checkout(owner, dto);
      expect(eterim.createTransaction).not.toHaveBeenCalled();
    });

    it('sem Eterim configurada nem simulação devolve 503', async () => {
      eterim.available = false;
      await expect(service.checkout(owner, dto)).rejects.toBeInstanceOf(ServiceUnavailableException);
    });
  });

  describe('webhook', () => {
    const body = (over: any = {}) => JSON.stringify({ event: 'transaction.paid', transaction_id: 'tx1', amount: 15000, status: 'paid', ...over });

    beforeEach(() => {
      prisma.payment.findUnique.mockResolvedValue(pendingPayment());
      prisma.payment.updateMany.mockResolvedValue({ count: 1 });
    });

    it('recusa assinatura inválida, em falta ou de outro segredo', async () => {
      const raw = Buffer.from(body());
      await expect(service.handleWebhook(raw, undefined)).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(service.handleWebhook(raw, 'sha256=abc')).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(service.handleWebhook(raw, sign(body(), 'outro-segredo'))).rejects.toBeInstanceOf(UnauthorizedException);
      expect(prisma.payment.updateMany).not.toHaveBeenCalled();
    });

    it('recusa se o corpo foi alterado depois de assinado', async () => {
      const signature = sign(body());
      const tampered = Buffer.from(body({ amount: 1 }));
      await expect(service.handleWebhook(tampered, signature)).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('sem segredo configurado devolve 503 (não aceita nada)', async () => {
      config.get.mockReturnValue(undefined);
      await expect(service.handleWebhook(Buffer.from(body()), sign(body()))).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('transaction.paid ativa o plano do casamento', async () => {
      const raw = body();
      await service.handleWebhook(Buffer.from(raw), sign(raw));

      expect(prisma.payment.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ status: 'PAID' }) }),
      );
      expect(prisma.wedding.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'w1' }, data: expect.objectContaining({ planId: 'plan-e' }) }),
      );
    });

    it('é idempotente: o mesmo evento repetido não volta a ativar nada', async () => {
      prisma.payment.updateMany.mockResolvedValue({ count: 0 }); // já estava PAID
      const raw = body();
      const result: any = await service.handleWebhook(Buffer.from(raw), sign(raw));

      expect(result).toEqual({ received: true });
      expect(prisma.wedding.update).not.toHaveBeenCalled();
    });

    it('valor diferente do esperado: não ativa o plano', async () => {
      const raw = body({ amount: 100 });
      await service.handleWebhook(Buffer.from(raw), sign(raw));
      expect(prisma.payment.updateMany).not.toHaveBeenCalled();
      expect(prisma.wedding.update).not.toHaveBeenCalled();
    });

    it('não baixa o plano se o casamento entretanto subiu para um superior', async () => {
      prisma.wedding.findUnique.mockResolvedValue({ plan: { priceKz: 35000 } });
      const raw = body();
      await service.handleWebhook(Buffer.from(raw), sign(raw));
      expect(prisma.wedding.update).not.toHaveBeenCalled();
    });

    it('expired e failed só atuam sobre pagamentos pendentes (um PAID nunca recua)', async () => {
      const raw = body({ event: 'transaction.expired', status: 'expired' });
      await service.handleWebhook(Buffer.from(raw), sign(raw));
      expect(prisma.payment.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'p1', status: 'PENDING' }, data: { status: 'EXPIRED' } }),
      );
    });

    it('um expired pode passar a paid mais tarde', async () => {
      prisma.payment.findUnique.mockResolvedValue(pendingPayment({ status: 'EXPIRED' }));
      const raw = body();
      await service.handleWebhook(Buffer.from(raw), sign(raw));
      expect(prisma.payment.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'p1', status: { not: 'PAID' } } }),
      );
      expect(prisma.wedding.update).toHaveBeenCalled();
    });

    it('transação desconhecida e eventos irrelevantes respondem 200 sem efeitos', async () => {
      prisma.payment.findUnique.mockResolvedValue(null);
      const raw = body();
      await expect(service.handleWebhook(Buffer.from(raw), sign(raw))).resolves.toEqual({ received: true });

      const other = body({ event: 'transaction.created' });
      await expect(service.handleWebhook(Buffer.from(other), sign(other))).resolves.toEqual({ received: true });
    });
  });

  describe('estado e simulação', () => {
    it('um utilizador não vê pagamentos de outro', async () => {
      prisma.payment.findUnique.mockResolvedValue(pendingPayment());
      await expect(service.getStatus(stranger, 'p1')).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('confirma na Eterim quando ainda está pendente', async () => {
      prisma.payment.findUnique.mockResolvedValue(pendingPayment());
      prisma.payment.updateMany.mockResolvedValue({ count: 1 });
      eterim.getTransaction.mockResolvedValue({ id: 'tx1', status: 'paid', amountKz: 15000 });

      await service.getStatus(owner, 'p1');

      expect(eterim.getTransaction).toHaveBeenCalledWith('tx1');
      expect(prisma.wedding.update).toHaveBeenCalled();
    });

    it('a simulação só funciona em pagamentos simulados e em modo de simulação', async () => {
      prisma.payment.findUnique.mockResolvedValue(pendingPayment({ simulated: false }));
      await expect(service.simulateOutcome(owner, 'p1', 'paid')).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
