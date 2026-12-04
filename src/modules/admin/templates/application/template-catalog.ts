import * as fs from 'fs';
import * as path from 'path';
import type { PrismaClient } from '@prisma/client';
import { TEMPLATE_NAME_PATTERN, TEMPLATE_VARIABLES } from '../../../invitations/application/invitation-template-renderer';

/**
 * Catálogo de modelos de convite: cada modelo é um par <nome>.html + <nome>.meta.json na pasta
 * de modelos (ver o README dessa pasta). Em src/ (seed com ts-node) e em dist/ (build) a pasta
 * fica no mesmo sítio em relação a este ficheiro.
 */
export const TEMPLATES_DIR = path.join(__dirname, '../../../invitations/application/templates');
export const DEFAULT_TEMPLATE = 'floral-elegante';

interface TemplateMeta {
  displayName: string;
  description: string;
  category: string;
  colors: string[];
  tags: string[];
}

export interface CatalogSyncResult {
  total: number;
  created: string[];
  updated: string[];
  skipped: number;
  failed: { name: string; error: string }[];
}

function loadMeta(dir: string, name: string): TemplateMeta {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, `${name}.meta.json`), 'utf8')) as TemplateMeta;
  if (!meta.displayName || !meta.description || !meta.category) {
    throw new Error('faltam displayName, description ou category');
  }
  if (!Array.isArray(meta.colors) || meta.colors.length !== 3) {
    throw new Error('"colors" tem de ter exatamente 3 cores');
  }
  return meta;
}

/**
 * Cria na base de dados os modelos que ainda não existem. Com `update`, volta também a escrever
 * o HTML e os metadados dos que já existem (por omissão não, para não apagar edições do painel admin).
 */
export async function syncTemplateCatalog(
  prisma: Pick<PrismaClient, 'invitationTemplate'>,
  options: { dir?: string; update?: boolean } = {},
): Promise<CatalogSyncResult> {
  const dir = options.dir ?? TEMPLATES_DIR;
  const result: CatalogSyncResult = { total: 0, created: [], updated: [], skipped: 0, failed: [] };

  if (!fs.existsSync(dir)) {
    throw new Error(`Pasta de modelos não encontrada: ${dir}`);
  }

  const names = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.meta.json'))
    .map((file) => file.replace(/\.meta\.json$/, ''))
    .sort();
  result.total = names.length;

  const existing = new Set(
    (await prisma.invitationTemplate.findMany({ select: { name: true } })).map((template) => template.name),
  );

  for (const name of names) {
    if (existing.has(name) && !options.update) {
      result.skipped++;
      continue;
    }
    try {
      if (!TEMPLATE_NAME_PATTERN.test(name)) throw new Error('nome inválido (só minúsculas, números e hífens)');

      const htmlPath = path.join(dir, `${name}.html`);
      if (!fs.existsSync(htmlPath)) throw new Error(`falta ${name}.html`);
      const htmlContent = fs.readFileSync(htmlPath, 'utf8');
      if (!htmlContent.includes('{{qrcodeDataUrl}}')) throw new Error('o modelo não inclui o QR Code ({{qrcodeDataUrl}})');

      const meta = loadMeta(dir, name);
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

      if (existing.has(name)) {
        await prisma.invitationTemplate.update({ where: { name }, data });
        result.updated.push(name);
      } else {
        await prisma.invitationTemplate.create({ data: { name, ...data } });
        result.created.push(name);
      }
    } catch (error) {
      result.failed.push({ name, error: (error as Error).message });
    }
  }

  return result;
}
