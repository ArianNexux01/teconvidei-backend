/**
 * Constrói um modelo de convite a partir de uma fonte editável + uma spec de arte.
 *
 *   node scripts/template-art/build-template.js <nome> [--quality 74] [--keep-art]
 *
 * Lê scripts/template-art/sources/<nome>.html (HTML pequeno e legível, com  --art: url("__ART__")  )
 * e scripts/template-art/sources/<nome>.spec.js (as camadas de ilustração), cozinha a arte num JPEG,
 * embute-o em data: URI no lugar de __ART__ e grava src/modules/invitations/application/templates/<nome>.html.
 * Com --keep-art grava também sources/<nome>.art.jpg, para ver a arte sozinha.
 *
 * Edite sempre a fonte em sources/, nunca o ficheiro final (leva megabytes de base64).
 */
const fs = require('fs');
const path = require('path');
const { bake } = require('./compose');

const SOURCES = path.join(__dirname, 'sources');
const TEMPLATES = path.join(__dirname, '../../src/modules/invitations/application/templates');

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

(async () => {
  const name = process.argv[2];
  if (!name || name.startsWith('--') || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) {
    console.error('Uso: node build-template.js <nome-em-minúsculas-com-hifens> [--quality 74] [--keep-art]');
    process.exit(2);
  }

  const htmlFile = path.join(SOURCES, `${name}.html`);
  const specFile = path.join(SOURCES, `${name}.spec.js`);
  for (const file of [htmlFile, specFile]) {
    if (!fs.existsSync(file)) {
      console.error(`Falta ${path.relative(process.cwd(), file)}`);
      process.exit(2);
    }
  }

  const html = fs.readFileSync(htmlFile, 'utf8');
  if (!html.includes('__ART__')) {
    console.error('A fonte não tem o marcador __ART__ (por exemplo  --art: url("__ART__");  em :root).');
    process.exit(2);
  }

  delete require.cache[require.resolve(specFile)];
  const loaded = require(specFile);
  const spec = typeof loaded === 'function' ? loaded() : loaded;

  const quality = Number(arg('quality', '74'));
  const result = await bake(spec, { quality });

  const out = path.join(TEMPLATES, `${name}.html`);
  const built = html.split('__ART__').join(result.dataUri);
  fs.writeFileSync(out, built);
  if (process.argv.includes('--keep-art')) {
    fs.writeFileSync(path.join(SOURCES, `${name}.art.jpg`), Buffer.from(result.dataUri.split(',')[1], 'base64'));
  }

  console.log(`${name}: arte ${(result.bytes / 1024).toFixed(0)} KB em ${(result.ms / 1000).toFixed(1)} s -> ${path.relative(process.cwd(), out)} (${(built.length / 1024).toFixed(0)} KB)`);
  if (result.bytes > 320 * 1024) console.log('AVISO: arte acima de 320 KB. Baixe a qualidade (--quality 66) ou simplifique.');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
