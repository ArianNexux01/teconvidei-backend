export class Phone {
  private readonly value: string;

  constructor(phone: string) {
    const cleaned = this.clean(phone);
    if (!this.isValid(cleaned)) {
      throw new Error(`Invalid phone number: ${phone}`);
    }
    this.value = cleaned;
  }

  private clean(phone: string): string {
    return phone.replace(/\D/g, '');
  }

  private isValid(phone: string): boolean {
    // Brazilian phone: 10-11 digits
    return phone.length >= 10 && phone.length <= 11;
  }

  getValue(): string {
    return this.value;
  }

  getFormatted(): string {
    if (this.value.length === 11) {
      return `(${this.value.slice(0, 2)}) ${this.value.slice(2, 7)}-${this.value.slice(7)}`;
    }
    return `(${this.value.slice(0, 2)}) ${this.value.slice(2, 6)}-${this.value.slice(6)}`;
  }

  toString(): string {
    return this.value;
  }
}

