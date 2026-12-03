import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PricingSettings } from '@prisma/client';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';

const SETTINGS_ID = 'default';

/**
 * Preços que o admin muda no painel: convite impresso avulso e pacote personalizado.
 * Guardados numa só linha; na primeira leitura é criada com os valores por omissão
 * (o preço do impresso começa em PRINTED_INVITE_PRICE_KZ, se estiver definido).
 */
@Injectable()
export class PricingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async get(): Promise<PricingSettings> {
    const existing = await this.prisma.pricingSettings.findUnique({ where: { id: SETTINGS_ID } });
    if (existing) return existing;

    const fromEnv = Number.parseInt(this.config.get<string>('PRINTED_INVITE_PRICE_KZ') ?? '', 10);
    return this.prisma.pricingSettings.upsert({
      where: { id: SETTINGS_ID },
      update: {},
      create: { id: SETTINGS_ID, ...(Number.isFinite(fromEnv) && fromEnv > 0 ? { printedInvitePriceKz: fromEnv } : {}) },
    });
  }

  async update(data: Partial<Omit<PricingSettings, 'id' | 'updatedAt'>>): Promise<PricingSettings> {
    await this.get();
    return this.prisma.pricingSettings.update({ where: { id: SETTINGS_ID }, data });
  }

  /** O que o cliente precisa para montar um pacote (público). */
  async publicCustomPricing() {
    const s = await this.get();
    return {
      enabled: s.customEnabled,
      baseKz: s.customBaseKz,
      guestPriceKz: s.customGuestPriceKz,
      printPriceKz: s.customPrintPriceKz,
      minGuests: s.customMinGuests,
      maxGuests: s.customMaxGuests,
      maxPrints: s.customMaxPrints,
      maxPhotos: s.customMaxPhotos,
      printedInvitePriceKz: s.printedInvitePriceKz,
    };
  }
}
