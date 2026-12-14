import { AnalyticsService, normalizePath, referrerHost } from './analytics.service';

describe('AnalyticsService', () => {
  const chrome = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36';
  let prisma: any;
  let service: AnalyticsService;

  beforeEach(() => {
    prisma = { pageView: { create: jest.fn().mockResolvedValue({}) }, $queryRaw: jest.fn() };
    const config = { get: (key: string) => ({ JWT_SECRET: 's', FRONTEND_URL: 'https://convideite.com' } as any)[key] };
    service = new AnalyticsService(prisma, config as any);
  });

  describe('normalizePath', () => {
    it('guarda o caminho sem query nem barra final', () => {
      expect(normalizePath('/e/ana-e-rui/?utm=x')).toBe('/e/ana-e-rui');
      expect(normalizePath('/')).toBe('/');
    });

    it('esconde os tokens dos convites, RSVP e livro de vozes', () => {
      expect(normalizePath('/convite/abc123secreto')).toBe('/convite/[token]');
      expect(normalizePath('/rsvp/abc123secreto')).toBe('/rsvp/[token]');
      expect(normalizePath('/voz/t0k3n')).toBe('/voz/[token]');
    });

    it('ignora áreas privadas e caminhos inválidos', () => {
      expect(normalizePath('/dashboard/guests')).toBeNull();
      expect(normalizePath('/admin')).toBeNull();
      expect(normalizePath('https://outro.site/')).toBeNull();
      expect(normalizePath('//outro.site')).toBeNull();
      expect(normalizePath('/<script>')).toBeNull();
    });
  });

  it('referrerHost fica só com o domínio externo', () => {
    expect(referrerHost('https://www.instagram.com/p/xyz', ['convideite.com'])).toBe('instagram.com');
    expect(referrerHost('https://convideite.com/e/x', ['convideite.com'])).toBeNull();
    expect(referrerHost('javascript:alert(1)', [])).toBeNull();
  });

  it('regista a visita com um identificador diário, sem guardar o IP', async () => {
    const now = new Date('2026-12-14T10:00:00Z');
    await service.record({ path: '/', ip: '41.63.1.2', userAgent: chrome, referrer: 'https://l.facebook.com/' }, now);
    const data = prisma.pageView.create.mock.calls[0][0].data;
    expect(data.path).toBe('/');
    expect(data.referrer).toBe('l.facebook.com');
    expect(data.visitorId).toHaveLength(32);
    expect(JSON.stringify(data)).not.toContain('41.63.1.2');

    await service.record({ path: '/', ip: '41.63.1.2', userAgent: chrome }, new Date('2026-12-15T10:00:00Z'));
    expect(prisma.pageView.create.mock.calls[1][0].data.visitorId).not.toBe(data.visitorId);
  });

  it('não conta robôs nem páginas privadas', async () => {
    await service.record({ path: '/', userAgent: 'facebookexternalhit/1.1' });
    await service.record({ path: '/', userAgent: '' });
    await service.record({ path: '/dashboard', userAgent: chrome });
    expect(prisma.pageView.create).not.toHaveBeenCalled();
  });

  it('um erro na base de dados não chega ao visitante', async () => {
    prisma.pageView.create.mockRejectedValue(new Error('db'));
    await expect(service.record({ path: '/', userAgent: chrome })).resolves.toBeUndefined();
  });

  it('o resumo preenche os dias sem visitas e soma os totais', async () => {
    prisma.$queryRaw
      .mockResolvedValueOnce([
        { day: '2026-12-13', visitors: 3, views: 5 },
        { day: '2026-12-14', visitors: 2, views: 4 },
      ])
      .mockResolvedValueOnce([{ path: '/', views: 9, visitors: 5 }])
      .mockResolvedValueOnce([]);
    const result = await service.summary(7, new Date('2026-12-14T12:00:00Z'));
    expect(result.series).toHaveLength(7);
    expect(result.series[0]).toEqual({ day: '2026-12-08', visitors: 0, views: 0 });
    expect(result.totals).toEqual({ visitorsToday: 2, visits7Days: 5, visitsPeriod: 5, viewsPeriod: 9 });
  });
});
