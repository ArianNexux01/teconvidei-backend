import { BadRequestException, Injectable } from '@nestjs/common';
import { SiteContacts } from '@prisma/client';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';

const ID = 'default';

/** Valores com que a linha nasce: os contactos que o site já mostrava. */
export const DEFAULT_SITE_CONTACTS = {
  whatsapp: '244958639746',
  phone: '244958639746',
  email: null,
  facebookUrl: 'https://www.facebook.com/convideite',
  facebookName: 'Convideite',
  instagramUrl: null,
  instagramHandle: null,
};

export interface SiteContactsInput {
  whatsapp?: string | null;
  phone?: string | null;
  email?: string | null;
  facebookUrl?: string | null;
  facebookName?: string | null;
  instagram?: string | null;
}

export type PublicSiteContacts = Omit<SiteContacts, 'id'>;

const blank = (value?: string | null) => !value || !value.trim();

/**
 * Número angolano em formato internacional, só dígitos (ex.: 244958639746).
 * Aceita "958 639 746", "+244 958 639 746" ou "00244...". Outros países: com o indicativo.
 */
export function normalizePhone(value?: string | null): string | null {
  if (blank(value)) return null;
  let digits = value!.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 9 && digits.startsWith('9')) digits = `244${digits}`;
  if (digits.length < 10 || digits.length > 15) {
    throw new BadRequestException('Número de telefone inválido. Use, por exemplo, 958 639 746 ou +244 958 639 746.');
  }
  return digits;
}

/** Só endereços https do próprio serviço, para o site nunca apontar para outro lado. */
function socialUrl(value: string, hosts: string[], label: string): string {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    throw new BadRequestException(`O link do ${label} não é válido.`);
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|web)\./, '');
  if (!hosts.includes(host) || url.pathname.length < 2) {
    throw new BadRequestException(`Indique o link do ${label} (ex.: https://www.${hosts[0]}/convideite).`);
  }
  // Endereço canónico (www, https): m.facebook.com e fb.com passam a www.facebook.com
  url.protocol = 'https:';
  url.hostname = `www.${hosts[0]}`;
  url.hash = '';
  return url.toString().replace(/\/$/, '');
}

/** Instagram: aceita o link do perfil ou só o nome (@convideite). */
export function normalizeInstagram(value?: string | null): { instagramUrl: string | null; instagramHandle: string | null } {
  if (blank(value)) return { instagramUrl: null, instagramHandle: null };
  const raw = value!.trim();
  const handleOnly = raw.replace(/^@/, '');
  if (/^[a-zA-Z0-9._]{1,30}$/.test(handleOnly)) {
    return { instagramUrl: `https://www.instagram.com/${handleOnly}`, instagramHandle: handleOnly };
  }
  const url = socialUrl(raw, ['instagram.com'], 'Instagram');
  const handle = new URL(url).pathname.split('/').filter(Boolean)[0] ?? '';
  if (!/^[a-zA-Z0-9._]{1,30}$/.test(handle)) throw new BadRequestException('O link do Instagram não é válido.');
  return { instagramUrl: `https://www.instagram.com/${handle}`, instagramHandle: handle };
}

@Injectable()
export class SiteContactsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<PublicSiteContacts> {
    const row =
      (await this.prisma.siteContacts.findUnique({ where: { id: ID } })) ??
      (await this.prisma.siteContacts.upsert({ where: { id: ID }, update: {}, create: { id: ID, ...DEFAULT_SITE_CONTACTS } }));
    const { id: _id, ...contacts } = row;
    return contacts;
  }

  async update(input: SiteContactsInput): Promise<PublicSiteContacts> {
    await this.get();
    const data: Partial<Omit<SiteContacts, 'id' | 'updatedAt'>> = {};

    if (input.whatsapp !== undefined) data.whatsapp = normalizePhone(input.whatsapp);
    if (input.phone !== undefined) data.phone = normalizePhone(input.phone);
    if (input.email !== undefined) data.email = blank(input.email) ? null : input.email!.trim().toLowerCase();
    if (input.facebookUrl !== undefined) {
      data.facebookUrl = blank(input.facebookUrl) ? null : socialUrl(input.facebookUrl!.trim(), ['facebook.com', 'fb.com'], 'Facebook');
    }
    if (input.facebookName !== undefined) data.facebookName = blank(input.facebookName) ? null : input.facebookName!.trim();
    if (input.instagram !== undefined) Object.assign(data, normalizeInstagram(input.instagram));

    const { id: _id, ...contacts } = await this.prisma.siteContacts.update({ where: { id: ID }, data });
    return contacts;
  }
}
