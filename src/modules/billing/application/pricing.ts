/** Regras de preço e de troca de pacote, sem base de dados (testáveis à parte). */

export interface CustomPricing {
  customEnabled: boolean;
  customBaseKz: number;
  customGuestPriceKz: number;
  customPrintPriceKz: number;
  customMinGuests: number;
  customMaxGuests: number;
  customMaxPrints: number;
  customMaxPhotos: number | null;
}

/** O que um pacote dá ao evento. null = ilimitado. */
export interface PlanLimits {
  name?: string;
  priceKz: number;
  maxGuests: number | null;
  maxPhotos: number | null;
  includedPrints: number;
}

export const formatKz = (value: number) => `${String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} Kz`;

/** Preço do pacote personalizado: taxa base, mais cada convidado digital, mais cada convite impresso. */
export function customPriceKz(pricing: CustomPricing, guests: number, prints: number): number {
  return pricing.customBaseKz + guests * pricing.customGuestPriceKz + prints * pricing.customPrintPriceKz;
}

const atLeast = (next: number | null, current: number | null) =>
  next === null ? true : current === null ? false : next >= current;

/**
 * Trocar de pacote nunca pode tirar nada ao evento: nem convidados, nem fotos, nem convites impressos
 * já incluídos. Devolve a explicação do que ficaria a faltar, ou null se o novo pacote cobre o atual.
 */
export function coverageProblem(next: PlanLimits, current: PlanLimits): string | null {
  if (!atLeast(next.maxGuests, current.maxGuests)) {
    return current.maxGuests === null
      ? 'O seu plano atual já tem convidados ilimitados.'
      : `O seu plano atual permite ${current.maxGuests} convidados; este pacote tem menos.`;
  }
  if (!atLeast(next.maxPhotos, current.maxPhotos)) {
    return 'Este pacote tem menos fotos na galeria do que o seu plano atual.';
  }
  if (next.includedPrints < current.includedPrints) {
    return `O seu plano atual inclui ${current.includedPrints} convites impressos; este pacote tem menos.`;
  }
  return null;
}

/** Fotos do pacote personalizado: o que o admin definiu, mas nunca menos do que o evento já tem. */
export function customPhotos(pricing: CustomPricing, current: PlanLimits): number | null {
  if (pricing.customMaxPhotos === null || current.maxPhotos === null) return null;
  return Math.max(pricing.customMaxPhotos, current.maxPhotos);
}

/** Código estável: o mesmo pacote personalizado é reaproveitado (e os pagamentos pendentes também). */
export function customPlanCode(guests: number, prints: number, maxPhotos: number | null, priceKz: number): string {
  return `CUSTOM-${guests}G-${prints}P-${maxPhotos ?? 'U'}F-${priceKz}`;
}

export function customPlanFeatures(guests: number, prints: number, maxPhotos: number | null): string[] {
  return [
    `Até ${guests} convidados`,
    prints > 0 ? `${prints} ${prints === 1 ? 'convite impresso incluído' : 'convites impressos incluídos'}` : null,
    maxPhotos === null ? 'Fotos ilimitadas na galeria' : `Até ${maxPhotos} fotos na galeria`,
    'Convites digitais com QR Code',
    'Confirmação de presença online',
  ].filter((f): f is string => f !== null);
}
