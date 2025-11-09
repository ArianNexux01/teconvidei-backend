import { PrismaClient, VendorCategory } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding vendors...');

  // Create vendor users
  const vendorUsers = [];
  
  const vendors = [
    {
      email: 'fotografo@example.com',
      category: VendorCategory.PHOTOGRAPHY,
      businessName: 'Studio Foto Momentos',
      contactPerson: 'João Silva',
      phone: '(11) 98765-4321',
      city: 'São Paulo',
      state: 'SP',
      description: 'Fotografia profissional para casamentos com mais de 10 anos de experiência. Especializados em capturar momentos únicos e emocionantes.',
      priceRange: 'R$ 3.000 - R$ 8.000',
      services: ['Fotografia cerimônia', 'Fotografia recepção', 'Ensaio pré-wedding', 'Álbum digital', 'Álbum impresso'],
      portfolio: [
        'https://images.unsplash.com/photo-1519741497674-611481863552?w=500',
        'https://images.unsplash.com/photo-1511285560929-80b456fea0bc?w=500',
        'https://images.unsplash.com/photo-1606800052052-a08af7148866?w=500',
      ],
    },
    {
      email: 'buffet@example.com',
      category: VendorCategory.CATERING,
      businessName: 'Buffet Sabor & Arte',
      contactPerson: 'Maria Santos',
      phone: '(11) 97654-3210',
      city: 'São Paulo',
      state: 'SP',
      description: 'Buffet completo para casamentos com opções personalizadas de menu. Atendemos de 50 a 500 convidados.',
      priceRange: 'R$ 120 - R$ 200 por pessoa',
      services: ['Buffet completo', 'Bar open', 'Decoração de mesa', 'Equipe de garçons', 'Serviço de copa'],
      portfolio: [
        'https://images.unsplash.com/photo-1555244162-803834f70033?w=500',
        'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=500',
      ],
    },
    {
      email: 'decoracao@example.com',
      category: VendorCategory.DECORATION,
      businessName: 'Flores & Encantos Decoração',
      contactPerson: 'Ana Costa',
      phone: '(11) 96543-2109',
      city: 'Rio de Janeiro',
      state: 'RJ',
      description: 'Decoração exclusiva e personalizada para tornar seu dia ainda mais especial.',
      priceRange: 'R$ 5.000 - R$ 15.000',
      services: ['Decoração cerimônia', 'Decoração recepção', 'Arranjos florais', 'Iluminação', 'Mobiliário'],
      portfolio: [
        'https://images.unsplash.com/photo-1478146896981-b80fe463b330?w=500',
        'https://images.unsplash.com/photo-1519167758481-83f29da8c46b?w=500',
      ],
    },
    {
      email: 'dj@example.com',
      category: VendorCategory.MUSIC_DJ,
      businessName: 'DJ Premium Events',
      contactPerson: 'Carlos Oliveira',
      phone: '(11) 95432-1098',
      city: 'São Paulo',
      state: 'SP',
      description: 'DJ profissional com equipamento de última geração e playlist personalizada.',
      priceRange: 'R$ 2.000 - R$ 5.000',
      services: ['DJ profissional', 'Som e iluminação', 'Playlist personalizada', 'MC para cerimônia'],
      portfolio: [],
    },
    {
      email: 'makeup@example.com',
      category: VendorCategory.MAKEUP,
      businessName: 'Beauty by Glamour',
      contactPerson: 'Fernanda Lima',
      phone: '(21) 94321-0987',
      city: 'Rio de Janeiro',
      state: 'RJ',
      description: 'Maquiagem profissional para noivas com produtos de alta qualidade e técnicas modernas.',
      priceRange: 'R$ 800 - R$ 2.000',
      services: ['Maquiagem noiva', 'Penteado', 'Teste de maquiagem', 'Makeup madrinhas'],
      portfolio: [
        'https://images.unsplash.com/photo-1487412947147-5cebf100ffc2?w=500',
      ],
    },
  ];

  for (const vendor of vendors) {
    const hashedPassword = await bcrypt.hash('senha123', 10);
    
    // Create vendor user
    const user = await prisma.user.upsert({
      where: { email: vendor.email },
      update: {},
      create: {
        email: vendor.email,
        password: hashedPassword,
        role: 'VENDOR',
        isActive: true,
      },
    });

    // Create vendor profile
    await prisma.vendorProfile.upsert({
      where: { userId: user.id },
      update: {
        businessName: vendor.businessName,
        contactPerson: vendor.contactPerson,
        email: vendor.email,
        phone: vendor.phone,
        category: vendor.category,
        city: vendor.city,
        state: vendor.state,
        description: vendor.description,
        priceRange: vendor.priceRange,
        services: vendor.services,
        portfolio: vendor.portfolio,
        isActive: true,
        rating: Math.random() * 2 + 3, // Random rating between 3.0 and 5.0
        reviewCount: Math.floor(Math.random() * 50) + 5, // Random reviews between 5 and 55
      },
      create: {
        userId: user.id,
        businessName: vendor.businessName,
        contactPerson: vendor.contactPerson,
        email: vendor.email,
        phone: vendor.phone,
        category: vendor.category,
        city: vendor.city,
        state: vendor.state,
        description: vendor.description,
        priceRange: vendor.priceRange,
        services: vendor.services,
        portfolio: vendor.portfolio,
        isActive: true,
        rating: Math.random() * 2 + 3,
        reviewCount: Math.floor(Math.random() * 50) + 5,
      },
    });

    console.log(`✅ Created vendor: ${vendor.businessName}`);
  }

  console.log('✨ Seeding completed!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

