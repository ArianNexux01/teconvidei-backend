/**
 * Carrega os modelos de convite para a base de dados.
 *
 * Fonte única: a pasta src/modules/invitations/application/templates. Cada modelo é um par
 * <nome>.html + <nome>.meta.json (ver o README dessa pasta).
 *
 * Uso: npm run prisma:seed:templates [-- --update]
 *   por omissão só cria os modelos que ainda não existem (não apaga edições feitas no painel admin);
 *   com --update, volta a escrever o HTML e os metadados dos que já existem.
 */
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { TEMPLATE_NAME_PATTERN, TEMPLATE_VARIABLES } from '../src/modules/invitations/application/invitation-template-renderer';

const prisma = new PrismaClient();
const update = process.argv.includes('--update');

const TEMPLATES_DIR = path.join(__dirname, '../src/modules/invitations/application/templates');
const DEFAULT_TEMPLATE = 'floral-elegante';

interface TemplateMeta {
  displayName: string;
  description: string;
  category: string;
  colors: string[];
  tags: string[];
  isDefault?: boolean;
}

function loadMeta(name: string): TemplateMeta {
  const meta = JSON.parse(fs.readFileSync(path.join(TEMPLATES_DIR, `${name}.meta.json`), 'utf8')) as TemplateMeta;
  if (!meta.displayName || !meta.description || !meta.category) {
    throw new Error('faltam displayName, description ou category');
  }
  if (!Array.isArray(meta.colors) || meta.colors.length !== 3) {
    throw new Error('"colors" tem de ter exatamente 3 cores');
  }
  return meta;
}

async function main() {
  const names = fs
    .readdirSync(TEMPLATES_DIR)
    .filter((file) => file.endsWith('.meta.json'))
    .map((file) => file.replace(/\.meta\.json$/, ''))
    .sort();

  let created = 0;
  let updated = 0;
  let skipped = 0;
  const failed: string[] = [];

  for (const name of names) {
    try {
      if (!TEMPLATE_NAME_PATTERN.test(name)) throw new Error('nome inválido (só minúsculas, números e hífens)');

      const htmlPath = path.join(TEMPLATES_DIR, `${name}.html`);
      if (!fs.existsSync(htmlPath)) throw new Error(`falta ${name}.html`);

      const htmlContent = fs.readFileSync(htmlPath, 'utf8');
      if (!htmlContent.includes('{{qrcodeDataUrl}}')) throw new Error('o modelo não inclui o QR Code ({{qrcodeDataUrl}})');

      const meta = loadMeta(name);
      const data = {
        displayName: meta.displayName,
        description: meta.description,
        category: meta.category,
        htmlContent,
        preview: `/templates/${name}.png`,
        colors: meta.colors,
        tags: meta.tags ?? [],
        variables: [...TEMPLATE_VARIABLES],
        isActive: true,
        isDefault: name === DEFAULT_TEMPLATE,
      };

      const existing = await prisma.invitationTemplate.findUnique({ where: { name } });

      if (!existing) {
        await prisma.invitationTemplate.create({ data: { name, ...data } });
        created++;
        console.log(`+ ${name}`);
      } else if (update) {
        await prisma.invitationTemplate.update({ where: { name }, data });
        updated++;
        console.log(`~ ${name} atualizado`);
      } else {
        skipped++;
      }
    } catch (error) {
      failed.push(name);
      console.error(`! ${name}: ${(error as Error).message}`);
    }
  }

  console.log(`\n${names.length} modelos: ${created} criados, ${updated} atualizados, ${skipped} já existiam${failed.length ? `, ${failed.length} com erro` : ''}`);
  if (skipped > 0 && !update) console.log('Use "-- --update" para voltar a escrever os que já existem.');
  if (failed.length > 0) process.exit(1);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
