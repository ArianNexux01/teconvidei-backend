/**
 * Cria (ou confirma) as contas de demonstração: noivo, fornecedor e administrador.
 * É idempotente: pode correr várias vezes sem duplicar nem alterar passwords existentes.
 *
 * Uso: npm run prisma:seed:accounts
 *
 * Passwords (só para desenvolvimento):
 *   SEED_DEMO_PASSWORD   noivo e fornecedor (por omissão: demo123)
 *   SEED_ADMIN_PASSWORD  administrador      (por omissão: admin123)
 * Em produção é obrigatório definir ambas.
 */
import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';

const prisma = new PrismaClient();

const isProduction = process.env.NODE_ENV === 'production';
const demoPassword = process.env.SEED_DEMO_PASSWORD || (isProduction ? '' : 'demo123');
const adminPassword = process.env.SEED_ADMIN_PASSWORD || (isProduction ? '' : 'admin123');

const ACCOUNTS = {
  admin: 'admin@teconvidei.com',
  couple: 'noivo@teconvidei.com',
  vendor: 'fornecedor@teconvidei.com',
};

async function ensureUser(email: string, role: UserRole, password: string) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    // Não mexe na password; só garante o papel e que a conta está ativa
    const user = await prisma.user.update({ where: { id: existing.id }, data: { role, isActive: true } });
    console.log(`= ${email} já existia (${role})`);
    return user;
  }

  const user = await prisma.user.create({
    data: { email, role, isActive: true, password: await bcrypt.hash(password, 10) },
  });
  console.log(`+ ${email} criado (${role})`);
  return user;
}

async function ensureCoupleWedding(ownerId: string) {
  const slug = 'mariana-e-paulo';
  if (await prisma.wedding.findUnique({ where: { slug } })) {
    console.log('= casamento de demonstração do noivo já existia');
    return;
  }

  const wedding = await prisma.wedding.create({
    data: {
      ownerId,
      slug,
      coupleName1: 'Mariana Fernandes',
      coupleName2: 'Paulo Domingos',
      weddingDate: new Date('2027-03-20T00:00:00.000Z'),
      ceremonyTime: '15:00',
      receptionTime: '18:00',
      ceremonyVenue: 'Igreja de São Paulo',
      ceremonyAddress: 'Luanda',
      receptionVenue: 'Salão de Festas',
      receptionAddress: 'Luanda',
      dressCode: 'Traje social',
      story: 'Conhecemo-nos na faculdade e decidimos celebrar com quem mais gostamos.',
      invitationTemplate: 'classico',
      status: 'PLANNING',
    },
  });

  const [tableA, tableB] = await Promise.all([
    prisma.table.create({ data: { weddingId: wedding.id, name: 'Mesa 1 - Família', capacity: 8 } }),
    prisma.table.create({ data: { weddingId: wedding.id, name: 'Mesa 2 - Amigos', capacity: 8 } }),
  ]);

  const guests: Array<[string, string, 'PENDING' | 'ACCEPTED' | 'DECLINED', string?, string?]> = [
    ['Helena', 'Fernandes', 'ACCEPTED', 'Família', tableA.id],
    ['Joaquim', 'Fernandes', 'ACCEPTED', 'Família', tableA.id],
    ['Teresa', 'Domingos', 'ACCEPTED', 'Família', tableA.id],
    ['Bruno', 'Santos', 'ACCEPTED', 'Amigos', tableB.id],
    ['Inês', 'Matos', 'DECLINED', 'Amigos'],
    ['Rui', 'Cardoso', 'PENDING', 'Amigos'],
    ['Sandra', 'Lopes', 'PENDING', 'Colegas'],
    ['Miguel', 'Teixeira', 'PENDING', 'Colegas'],
  ];

  await prisma.guest.createMany({
    data: guests.map(([firstName, lastName, rsvpStatus, familyGroup, tableId], index) => ({
      weddingId: wedding.id,
      firstName,
      lastName,
      email: `${firstName.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')}.${index}@exemplo.com`,
      rsvpStatus,
      familyGroup,
      tableId,
      invitationToken: randomBytes(32).toString('hex'),
    })),
  });

  await prisma.budgetItem.createMany({
    data: [
      { weddingId: wedding.id, category: 'VENUE', name: 'Aluguer do salão', estimatedCost: 450000, actualCost: 450000, paid: 150000 },
      { weddingId: wedding.id, category: 'CATERING', name: 'Catering', estimatedCost: 600000, actualCost: 0, paid: 0 },
      { weddingId: wedding.id, category: 'PHOTOGRAPHY', name: 'Fotografia e vídeo', estimatedCost: 250000, actualCost: 0, paid: 0 },
    ],
  });

  console.log('+ casamento de demonstração do noivo criado (8 convidados, 2 mesas, orçamento)');
}

async function ensureVendorProfile(userId: string, email: string) {
  const existing = await prisma.vendorProfile.findUnique({ where: { userId } });
  if (existing) {
    console.log('= perfil do fornecedor já existia');
    return;
  }

  await prisma.vendorProfile.create({
    data: {
      userId,
      category: 'PHOTOGRAPHY',
      businessName: 'Estúdio Luz de Luanda',
      contactPerson: 'Carlos Mendes',
      email,
      phone: '900000000',
      city: 'Luanda',
      description: 'Fotografia e vídeo para casamentos e eventos. Cobertura completa da cerimónia à festa.',
      priceRange: '150 000 Kz - 600 000 Kz',
      services: ['Fotografia de casamento', 'Vídeo', 'Álbum impresso', 'Sessão de noivos'],
      isActive: true,
    },
  });
  console.log('+ perfil do fornecedor criado (Fotografia)');
}

async function main() {
  if (isProduction && (!demoPassword || !adminPassword)) {
    throw new Error('Em produção defina SEED_DEMO_PASSWORD e SEED_ADMIN_PASSWORD.');
  }

  await ensureUser(ACCOUNTS.admin, 'ADMIN', adminPassword);
  const couple = await ensureUser(ACCOUNTS.couple, 'COUPLE_ADMIN', demoPassword);
  const vendor = await ensureUser(ACCOUNTS.vendor, 'VENDOR', demoPassword);

  await ensureCoupleWedding(couple.id);
  await ensureVendorProfile(vendor.id, ACCOUNTS.vendor);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
