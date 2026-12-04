/**
 * Carrega os modelos de convite para a base de dados.
 *
 * Fonte única: a pasta src/modules/invitations/application/templates. Cada modelo é um par
 * <nome>.html + <nome>.meta.json (ver o README dessa pasta). O backend faz o mesmo sozinho ao
 * arrancar (só cria os que faltam); este script serve para desenvolvimento e para --update.
 *
 * Uso: npm run prisma:seed:templates [-- --update]
 *   por omissão só cria os modelos que ainda não existem (não apaga edições feitas no painel admin);
 *   com --update, volta a escrever o HTML e os metadados dos que já existem.
 */
import { PrismaClient } from '@prisma/client';
import { syncTemplateCatalog } from '../src/modules/admin/templates/application/template-catalog';

const prisma = new PrismaClient();
const update = process.argv.includes('--update');

async function main() {
  const result = await syncTemplateCatalog(prisma, { update });
  result.created.forEach((name) => console.log(`+ ${name}`));
  result.updated.forEach((name) => console.log(`~ ${name} atualizado`));
  result.failed.forEach(({ name, error }) => console.error(`! ${name}: ${error}`));

  console.log(
    `\n${result.total} modelos: ${result.created.length} criados, ${result.updated.length} atualizados, ` +
      `${result.skipped} já existiam${result.failed.length ? `, ${result.failed.length} com erro` : ''}`,
  );
  if (result.skipped > 0 && !update) console.log('Use "-- --update" para voltar a escrever os que já existem.');
  if (result.failed.length > 0) process.exit(1);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
