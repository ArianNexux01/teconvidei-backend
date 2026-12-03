import { coverageProblem, customPhotos, customPlanCode, customPriceKz, PlanLimits } from './pricing';

const pricing = {
  customEnabled: true,
  customBaseKz: 5000,
  customGuestPriceKz: 60,
  customPrintPriceKz: 900,
  customMinGuests: 20,
  customMaxGuests: 2000,
  customMaxPrints: 2000,
  customMaxPhotos: 300 as number | null,
};

const plan = (over: Partial<PlanLimits> = {}): PlanLimits => ({
  priceKz: 15000,
  maxGuests: 200,
  maxPhotos: 200,
  includedPrints: 0,
  ...over,
});

describe('preços e troca de pacote', () => {
  it('pacote personalizado: base + convidados + impressos', () => {
    expect(customPriceKz(pricing, 100, 0)).toBe(11000);
    expect(customPriceKz(pricing, 100, 100)).toBe(101000);
  });

  it('um pacote que cobre o atual passa', () => {
    expect(coverageProblem(plan({ maxGuests: 300, includedPrints: 50 }), plan())).toBeNull();
    expect(coverageProblem(plan({ maxGuests: null, maxPhotos: null }), plan())).toBeNull();
  });

  it('não deixa perder convidados, fotos ou impressos', () => {
    expect(coverageProblem(plan({ maxGuests: 100 }), plan())).toMatch(/200 convidados/);
    expect(coverageProblem(plan({ maxGuests: 5000 }), plan({ maxGuests: null }))).toMatch(/ilimitados/);
    expect(coverageProblem(plan({ maxPhotos: 50 }), plan())).toMatch(/fotos/);
    expect(coverageProblem(plan({ includedPrints: 10 }), plan({ includedPrints: 50 }))).toMatch(/50 convites impressos/);
  });

  it('as fotos do pacote personalizado nunca ficam abaixo das do plano atual', () => {
    expect(customPhotos(pricing, plan({ maxPhotos: 500 }))).toBe(500);
    expect(customPhotos(pricing, plan({ maxPhotos: 20 }))).toBe(300);
    expect(customPhotos(pricing, plan({ maxPhotos: null }))).toBeNull();
    expect(customPhotos({ ...pricing, customMaxPhotos: null }, plan())).toBeNull();
  });

  it('o código do pacote personalizado é estável e muda com o preço', () => {
    expect(customPlanCode(100, 50, null, 56000)).toBe(customPlanCode(100, 50, null, 56000));
    expect(customPlanCode(100, 50, null, 56000)).not.toBe(customPlanCode(100, 50, null, 60000));
  });
});
