import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🔍 Checking vendors...\n');

  const vendors = await prisma.vendorProfile.findMany({
    include: {
      user: {
        select: {
          email: true,
        },
      },
    },
  });

  console.log(`Found ${vendors.length} vendors:\n`);

  vendors.forEach((vendor) => {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`ID: ${vendor.id}`);
    console.log(`Business: ${vendor.businessName}`);
    console.log(`Category: ${vendor.category}`);
    console.log(`Email: ${vendor.user.email}`);
    console.log(`City: ${vendor.city}`);
    console.log(`Active: ${vendor.isActive}`);
    console.log(`Rating: ${vendor.rating}`);
    console.log('');
  });

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  console.log('✅ Check completed!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

