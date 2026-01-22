import { PrismaClient } from '@prisma/client';
import { randomBytes } from 'crypto';

const prisma = new PrismaClient();

async function main() {
  console.log('🎯 Criando convidados de teste com tokens...\n');

  // Buscar ou criar casamento de teste
  let wedding = await prisma.wedding.findFirst();
  
  if (!wedding) {
    console.log('⚠️  Nenhum casamento encontrado. Criando casamento de teste...');
    
    // Criar usuário primeiro
    const user = await prisma.user.create({
      data: {
        email: 'teste@teconvidei.com',
        password: '$2b$10$abcdefghijklmnopqrstuvwxyz123456', // senha hash fictícia
        role: 'COUPLE_ADMIN',
      },
    });

    wedding = await prisma.wedding.create({
      data: {
        ownerId: user.id,
        coupleName1: 'João',
        coupleName2: 'Maria',
        weddingDate: new Date('2025-12-25'),
        ceremonyVenue: 'Igreja São Francisco',
        receptionVenue: 'Salão de Festas Elegante',
        slug: 'joao-maria-2025',
      },
    });
    
    console.log('✅ Casamento de teste criado!\n');
  }

  // Criar 5 convidados de teste com tokens conhecidos
  const guestsData = [
    { firstName: 'Pedro', lastName: 'Silva' },
    { firstName: 'Ana', lastName: 'Santos' },
    { firstName: 'Carlos', lastName: 'Oliveira' },
    { firstName: 'Juliana', lastName: 'Costa' },
    { firstName: 'Rafael', lastName: 'Almeida' },
  ];

  console.log('Criando convidados:\n');

  for (const guestData of guestsData) {
    const token = randomBytes(32).toString('hex');
    
    const guest = await prisma.guest.create({
      data: {
        weddingId: wedding.id,
        firstName: guestData.firstName,
        lastName: guestData.lastName,
        email: `${guestData.firstName.toLowerCase()}@example.com`,
        rsvpStatus: 'PENDING',
        invitationToken: token,
      },
    });

    console.log(`✅ ${guest.firstName} ${guest.lastName}`);
    console.log(`   Token: ${token}`);
    console.log(`   URL: http://localhost:3000/validate-invite/${token}`);
    console.log('');
  }

  console.log('\n🎉 Convidados de teste criados com sucesso!');
  console.log('\n📋 Para testar:');
  console.log('1. Copie uma das URLs acima');
  console.log('2. Gere um QR Code em: https://www.qr-code-generator.com/');
  console.log('3. Ou use o script: node scripts/generate-qrcode.js [TOKEN]');
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error('❌ Erro:', e);
    await prisma.$disconnect();
    process.exit(1);
  });

