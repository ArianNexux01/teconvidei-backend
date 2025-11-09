import { PrismaClient } from '@prisma/client';
import * as fs from 'fs/promises';
import * as path from 'path';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Populando templates de convites...');

  const templatesDir = path.join(__dirname, '../src/modules/invitations/application/templates');

  const templates = [
    {
      name: 'floral-elegante',
      displayName: 'Floral Elegante',
      description: 'Design sofisticado com flores, borboletas e tipografia elegante',
      category: 'romantic',
      preview: '🦋🌸',
      colors: ['#f5f1e8', '#c4b5a0', '#8b7355'],
      tags: ['Romântico', 'Clássico', 'Flores'],
      isDefault: true,
    },
    {
      name: 'rustico',
      displayName: 'Rústico',
      description: 'Estilo campo com texturas de madeira e tons terrosos',
      category: 'rustic',
      preview: '🌿🪵',
      colors: ['#f4ebe0', '#8b6f47', '#5a4a3a'],
      tags: ['Rústico', 'Natural', 'Campo'],
      isDefault: false,
    },
    {
      name: 'classico',
      displayName: 'Clássico Sofisticado',
      description: 'Preto e dourado com ornamentos clássicos e monograma',
      category: 'classic',
      preview: '✨💛',
      colors: ['#1a1a1a', '#d4af37', '#b8945f'],
      tags: ['Luxo', 'Elegante', 'Formal'],
      isDefault: false,
    },
    {
      name: 'moderno',
      displayName: 'Moderno',
      description: 'Design assimétrico com cores vibrantes e layout contemporâneo',
      category: 'modern',
      preview: '🎨🌊',
      colors: ['#00b894', '#00cec9', '#2d3436'],
      tags: ['Moderno', 'Colorido', 'Jovem'],
      isDefault: false,
    },
    {
      name: 'botanico',
      displayName: 'Botânico',
      description: 'Verde natureza com folhas e elementos orgânicos',
      category: 'botanical',
      preview: '🌱🍃',
      colors: ['#e8f5e9', '#66bb6a', '#2e7d32'],
      tags: ['Natural', 'Verde', 'Orgânico'],
      isDefault: false,
    },
  ];

  const variables = [
    'guestName',
    'coupleName1',
    'coupleName2',
    'initials',
    'dayOfWeek',
    'dayNumber',
    'monthName',
    'monthYear',
    'year',
    'ceremonyTime',
    'ceremonyVenue',
    'ceremonyAddress',
    'ceremonyGoogleMapsLink',
    'receptionTime',
    'receptionVenue',
    'receptionAddress',
    'receptionGoogleMapsLink',
    'customMessage',
    'dressCode',
    'qrcodeDataUrl',
    'rsvpUrl',
    'parent1Name1',
    'parent1Name2',
    'parent2Name1',
    'parent2Name2',
  ];

  for (const template of templates) {
    const fileName = `${template.name}.html`;
    const filePath = path.join(templatesDir, fileName);

    try {
      // Ler conteúdo HTML do arquivo
      const htmlContent = await fs.readFile(filePath, 'utf-8');

      // Verificar se já existe
      const existing = await prisma.invitationTemplate.findUnique({
        where: { name: template.name },
      });

      if (existing) {
        console.log(`  ⏭️  Template "${template.displayName}" já existe, atualizando...`);
        await prisma.invitationTemplate.update({
          where: { name: template.name },
          data: {
            displayName: template.displayName,
            description: template.description,
            category: template.category,
            htmlContent,
            preview: template.preview,
            colors: template.colors,
            tags: template.tags,
            variables,
            isActive: true,
            isDefault: template.isDefault,
          },
        });
      } else {
        console.log(`  ✅ Criando template "${template.displayName}"...`);
        await prisma.invitationTemplate.create({
          data: {
            name: template.name,
            displayName: template.displayName,
            description: template.description,
            category: template.category,
            htmlContent,
            preview: template.preview,
            colors: template.colors,
            tags: template.tags,
            variables,
            isActive: true,
            isDefault: template.isDefault,
          },
        });
      }
    } catch (error) {
      console.error(`  ❌ Erro ao processar template "${template.name}":`, error.message);
    }
  }

  console.log('\n✅ Templates populados com sucesso!');
}

main()
  .catch((e) => {
    console.error('❌ Erro ao popular templates:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

