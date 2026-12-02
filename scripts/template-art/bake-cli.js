/**
 * Cozinha uma spec num JPEG.
 *   node scripts/template-art/bake-cli.js <spec.js> --out <ficheiro.jpg> [--quality 76] [--svg <ficheiro.svg>]
 * O spec.js exporta o objeto spec (ou uma função que o devolve). Escreve peso e tempo no fim.
 */
const fs = require('fs');
const path = require('path');
const { bake, compose } = require('./compose');

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

(async () => {
  const specFile = process.argv[2];
  if (!specFile || specFile.startsWith('--')) {
    console.error('Uso: node bake-cli.js <spec.js> --out <ficheiro.jpg> [--quality 76] [--svg <ficheiro.svg>]');
    process.exit(2);
  }
  const loaded = require(path.resolve(specFile));
  const spec = typeof loaded === 'function' ? loaded() : loaded;

  if (arg('svg', '')) fs.writeFileSync(arg('svg', ''), compose(spec));

  const out = arg('out', 'art.jpg');
  const result = await bake(spec, { out, quality: Number(arg('quality', '76')) });
  console.log(`${out}  ${(result.bytes / 1024).toFixed(0)} KB  ${(result.ms / 1000).toFixed(1)} s`);
  if (result.bytes > 300 * 1024) console.log('AVISO: acima de 300 KB. Baixe a qualidade ou simplifique a arte.');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
