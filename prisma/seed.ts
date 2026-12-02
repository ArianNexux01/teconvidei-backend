import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // O seed cria contas de demonstração: não deve correr em produção sem password própria
  const isProduction = process.env.NODE_ENV === 'production';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (isProduction && !adminPassword) {
    throw new Error('Defina SEED_ADMIN_PASSWORD para correr o seed em produção.');
  }

  // Create a demo wedding account
  const hashedPassword = await bcrypt.hash('demo123', 10);

  const user = await prisma.user.create({
    data: {
      email: 'casal@demo.com',
      password: hashedPassword,
      role: 'COUPLE_ADMIN',
    },
  });

  await prisma.user.create({
    data: {
      email: 'admin@teconvidei.com',
      password: await bcrypt.hash(adminPassword || 'admin123', 10),
      role: 'ADMIN',
    },
  });

  const wedding = await prisma.wedding.create({
    data: {
      coupleName1: 'Maria Silva',
      coupleName2: 'João Santos',
      weddingDate: new Date('2025-06-15'),
      ceremonyTime: '16:00',
      receptionTime: '19:00',
      venueName: 'Espaço Jardim das Rosas',
      venueAddress: 'Av. Principal, 456 - São Paulo, SP',
      story: 'Nos conhecemos em 2018, durante uma viagem ao litoral. Foi amor à primeira vista! Após 7 anos juntos, chegou o momento de celebrar nosso amor com todos vocês.',
      slug: 'maria-e-joao',
      publicPageEnabled: true,
      templateTheme: 'romantic',
      customMessage: 'Estamos muito felizes em compartilhar este momento especial com vocês!',
      ceremonyVenue: 'Igreja Nossa Senhora',
      ceremonyAddress: 'Rua das Flores, 123',
      ceremonyCity: 'São Paulo',
      ceremonyState: 'SP',
      ceremonyZip: '01234-567',
      receptionVenue: 'Espaço Jardim das Rosas',
      receptionAddress: 'Av. Principal, 456',
      receptionCity: 'São Paulo',
      receptionState: 'SP',
      receptionZip: '01234-890',
      dressCode: 'Traje de Gala',
      status: 'PLANNING',
      ownerId: user.id,
    },
  });

  // Create sample guests WITH INVITATION TOKENS
  const guestsData = [
    {
      weddingId: wedding.id,
      firstName: 'Ana',
      lastName: 'Costa',
      email: 'ana@example.com',
      guestType: 'ADULT',
      rsvpStatus: 'ACCEPTED',
      familyGroup: 'Família Silva',
      invitationToken: randomBytes(32).toString('hex'),
    },
    {
      weddingId: wedding.id,
      firstName: 'Pedro',
      lastName: 'Oliveira',
      email: 'pedro@example.com',
      guestType: 'ADULT',
      rsvpStatus: 'PENDING',
      familyGroup: 'Amigos',
      plusOne: true,
      invitationToken: randomBytes(32).toString('hex'),
    },
    {
      weddingId: wedding.id,
      firstName: 'Sofia',
      lastName: 'Mendes',
      email: 'sofia@example.com',
      guestType: 'ADULT',
      rsvpStatus: 'ACCEPTED',
      familyGroup: 'Família Santos',
      dietaryRestrictions: 'Vegetariana',
      invitationToken: randomBytes(32).toString('hex'),
    },
  ];

  await prisma.guest.createMany({
    data: guestsData as any,
  });

  console.log('\n🎫 Tokens de convite gerados para testes:');
  guestsData.forEach((guest) => {
    console.log(`✅ ${guest.firstName} ${guest.lastName}: http://localhost:3000/validate-invite/${guest.invitationToken}`);
  });

  // Create sample tables
  await prisma.table.createMany({
    data: [
      {
        weddingId: wedding.id,
        name: 'Mesa 1 - Família',
        capacity: 10,
        shape: 'round',
      },
      {
        weddingId: wedding.id,
        name: 'Mesa 2 - Amigos',
        capacity: 8,
        shape: 'round',
      },
    ],
  });

  // Create sample budget items
  await prisma.budgetItem.createMany({
    data: [
      {
        weddingId: wedding.id,
        category: 'VENUE',
        name: 'Locação do Espaço',
        estimatedCost: 15000,
        actualCost: 14500,
        paid: 14500,
        isPaid: true,
      },
      {
        weddingId: wedding.id,
        category: 'CATERING',
        name: 'Buffet',
        estimatedCost: 25000,
        actualCost: 0,
        paid: 5000,
        isPaid: false,
      },
      {
        weddingId: wedding.id,
        category: 'PHOTOGRAPHY',
        name: 'Fotografia',
        estimatedCost: 8000,
        actualCost: 7500,
        paid: 3750,
        isPaid: false,
      },
    ],
  });

  // Create sample gifts
  await prisma.gift.createMany({
    data: [
      {
        weddingId: wedding.id,
        type: 'PHYSICAL_ITEM',
        name: 'Jogo de Jantar',
        description: 'Conjunto completo para 12 pessoas',
        price: 450.0,
        status: 'AVAILABLE',
      },
      {
        weddingId: wedding.id,
        type: 'CASH_FUND',
        name: 'Lua de Mel',
        description: 'Contribuição para nossa viagem dos sonhos',
        isFund: true,
        fundGoal: 10000.0,
        fundRaised: 2500.0,
        status: 'AVAILABLE',
      },
    ],
  });

  // Create sample tasks
  await prisma.task.createMany({
    data: [
      {
        weddingId: wedding.id,
        title: 'Enviar convites',
        description: 'Finalizar e enviar todos os convites digitais',
        status: 'TODO',
        priority: 'HIGH',
        dueDate: new Date('2025-04-15'),
        category: '2 meses antes',
      },
      {
        weddingId: wedding.id,
        title: 'Confirmar cardápio com buffet',
        status: 'IN_PROGRESS',
        priority: 'MEDIUM',
        dueDate: new Date('2025-05-01'),
        category: '1 mês antes',
      },
    ],
  });

  console.log('✅ Database seeded successfully!');
  console.log('📧 Demo login: casal@demo.com / demo123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

