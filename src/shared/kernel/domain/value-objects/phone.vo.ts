/** Indicativo usado quando o número vem sem país (a plataforma é angolana). */
const DEFAULT_COUNTRY_CODE = '244';

/**
 * Número de telefone guardado em formato E.164 sem o "+" (ex.: 244923456789).
 * Aceita "+244 923 456 789", "00244923456789" ou só "923456789" (assume Angola).
 */
export class Phone {
  private readonly value: string;

  constructor(phone: string) {
    const normalized = Phone.normalize(phone);
    if (!normalized) {
      throw new Error(`Invalid phone number: ${phone}`);
    }
    this.value = normalized;
  }

  /** Devolve o número normalizado, ou null se não for um telefone válido. */
  static normalize(raw: string): string | null {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!/^\+?[\d\s().-]+$/.test(trimmed)) return null;

    let digits = trimmed.replace(/\D/g, '');
    const international = trimmed.startsWith('+') || digits.startsWith('00');
    if (digits.startsWith('00')) digits = digits.slice(2);

    if (!international) {
      // Número nacional angolano: 9 dígitos a começar por 9
      if (/^9\d{8}$/.test(digits)) digits = DEFAULT_COUNTRY_CODE + digits;
      else if (!digits.startsWith(DEFAULT_COUNTRY_CODE)) return null;
    }

    // E.164: até 15 dígitos, nunca a começar por 0
    if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
    if (digits.startsWith(DEFAULT_COUNTRY_CODE) && !/^2449\d{8}$/.test(digits)) return null;
    return digits;
  }

  static isValid(raw: string): boolean {
    return Phone.normalize(raw) !== null;
  }

  getValue(): string {
    return this.value;
  }

  equals(other: Phone): boolean {
    return this.value === other.value;
  }

  toString(): string {
    return `+${this.value}`;
  }
}
