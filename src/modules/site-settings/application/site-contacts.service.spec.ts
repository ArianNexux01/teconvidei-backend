import { BadRequestException } from '@nestjs/common';
import { DEFAULT_SITE_CONTACTS, SiteContactsService, normalizeInstagram, normalizePhone } from './site-contacts.service';

describe('SiteContactsService', () => {
  let row: any;
  let prisma: any;
  let service: SiteContactsService;

  beforeEach(() => {
    row = null;
    prisma = {
      siteContacts: {
        findUnique: jest.fn(async () => row),
        upsert: jest.fn(async ({ create }) => (row = { ...create, updatedAt: new Date() })),
        update: jest.fn(async ({ data }) => (row = { ...row, ...data })),
      },
    };
    service = new SiteContactsService(prisma);
  });

  it('na primeira leitura cria a linha com os contactos atuais do site', async () => {
    const contacts = await service.get();
    expect(contacts).toMatchObject(DEFAULT_SITE_CONTACTS);
    expect(contacts).not.toHaveProperty('id');
  });

  it('normaliza telefone, email, Facebook e Instagram', async () => {
    const result = await service.update({
      whatsapp: '958 639 746',
      phone: '+244 923 000 111',
      email: ' Ola@Convideite.com ',
      facebookUrl: 'm.facebook.com/convideite/',
      instagram: '@convideite',
    });
    expect(result).toMatchObject({
      whatsapp: '244958639746',
      phone: '244923000111',
      email: 'ola@convideite.com',
      facebookUrl: 'https://www.facebook.com/convideite',
      instagramUrl: 'https://www.instagram.com/convideite',
      instagramHandle: 'convideite',
    });
  });

  it('um campo vazio apaga o contacto', async () => {
    const result = await service.update({ email: '', instagram: '', facebookUrl: '' });
    expect(result).toMatchObject({ email: null, instagramUrl: null, instagramHandle: null, facebookUrl: null });
  });

  it('recusa links de outros sites e telefones inválidos', async () => {
    await expect(service.update({ facebookUrl: 'https://evil.example/convideite' })).rejects.toThrow(BadRequestException);
    await expect(service.update({ instagram: 'https://instagram.com.evil.example/x' })).rejects.toThrow(BadRequestException);
    expect(() => normalizePhone('123')).toThrow(BadRequestException);
  });

  it('Instagram aceita o link do perfil', () => {
    expect(normalizeInstagram('https://www.instagram.com/convideite/?hl=pt')).toEqual({
      instagramUrl: 'https://www.instagram.com/convideite',
      instagramHandle: 'convideite',
    });
  });
});
