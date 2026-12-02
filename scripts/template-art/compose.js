/**
 * Compositor de arte para convites.
 *
 * Uma "spec" descreve camadas de ilustração; compose() devolve um SVG e bake() "cozinha-o" num JPEG
 * (o PDF final só leva o JPEG, por isso os filtros pesados não custam nada na hora de enviar).
 *
 *   const spec = {
 *     width: 1240, height: 1754,           // px (A4 a 150 dpi); omissível
 *     background: '#faf6ef',               // cor de fundo; para texturas use uma camada 'paper'
 *     layers: [
 *       { type: 'wash', x: 0, y: 0, w: 900, h: 700, palette: 'blush', seed: 3 },
 *       { type: 'peony', x: 160, y: 140, size: 520, rotate: -20, palette: 'blush', seed: 4 },
 *     ],
 *   };
 *
 * CONVENÇÕES DAS PRIMITIVAS (para quem escreve módulos em lib/):
 *   - Cada módulo em lib/*.js exporta `catalog = { nome: { draw(ctx, opts, canvas), defaults, preview } }`.
 *   - draw devolve uma string SVG desenhada em torno da origem (0,0), que o compositor posiciona com
 *     translate(x,y) rotate(rotate) scale(scale). Flores: centradas na origem, cabem num círculo de
 *     diâmetro `size`. Ramos e folhagem: nascem na origem e crescem para cima (-y) com comprimento `size`.
 *     Superfícies de página inteira (paper, wash, pattern) usam `canvas.w` e `canvas.h` e ignoram a origem.
 *   - Filtros e gradientes: registe com ctx.def(xml) usando ids de ctx.id('nome'), nunca ids fixos.
 *   - Toda a aleatoriedade vem de ctx.rng(seed) (determinístico).
 *   - preview: { w, h, bg } só serve à galeria (tamanho do cartão e cor de fundo para ver a primitiva).
 */
const fs = require('fs');
const path = require('path');
const { rng } = require('./lib/rng');

const A4 = { width: 1240, height: 1754 };

/** Junta o `catalog` de todos os módulos de lib/ (ficheiros que começam por _ também contam). */
function loadCatalog() {
  const dir = path.join(__dirname, 'lib');
  const registry = {};
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort()) {
    const mod = require(path.join(dir, file));
    if (!mod.catalog) continue;
    for (const [name, entry] of Object.entries(mod.catalog)) {
      if (registry[name]) throw new Error(`Primitiva repetida "${name}" (${file})`);
      registry[name] = { ...entry, module: file };
    }
  }
  return registry;
}

function createContext(idPrefix = '') {
  let counter = 0;
  const defs = [];
  return {
    id: (name = 'x') => `${idPrefix}${name}${++counter}`,
    def: (xml) => defs.push(xml),
    defs,
    rng,
  };
}

const num = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);

/** Devolve o SVG completo da spec. */
function compose(spec, { idPrefix = '' } = {}) {
  const width = spec.width || A4.width;
  const height = spec.height || A4.height;
  const canvas = { w: width, h: height };
  const registry = loadCatalog();
  const ctx = createContext(idPrefix);

  const body = [];
  for (const layer of spec.layers || []) {
    const entry = registry[layer.type];
    if (!entry) throw new Error(`Primitiva desconhecida: "${layer.type}". Disponíveis: ${Object.keys(registry).sort().join(', ')}`);

    const { type, x, y, rotate, scale, flip, opacity, blend, ...rest } = layer;
    const opts = { ...(entry.defaults || {}), ...rest };
    const inner = entry.draw(ctx, opts, canvas);
    if (!inner) continue;

    const transform = [
      `translate(${num(x)} ${num(y)})`,
      rotate ? `rotate(${rotate})` : '',
      scale || flip ? `scale(${(scale || 1) * (flip ? -1 : 1)} ${scale || 1})` : '',
    ]
      .filter(Boolean)
      .join(' ');
    const attrs = [
      `transform="${transform}"`,
      opacity !== undefined ? `opacity="${opacity}"` : '',
      blend ? `style="mix-blend-mode:${blend}"` : '',
    ]
      .filter(Boolean)
      .join(' ');
    body.push(`<g ${attrs}>${inner}</g>`);
  }

  const background = spec.background ? `<rect width="${width}" height="${height}" fill="${spec.background}"/>` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<defs>${ctx.defs.join('')}</defs>${background}${body.join('')}</svg>`
  );
}

/** Renderiza a spec no Chromium e grava um JPEG. Devolve { file, bytes, ms, dataUri }. */
async function bake(spec, { out, quality = 76 } = {}) {
  const puppeteer = require(path.join(__dirname, '../../node_modules/puppeteer'));
  const width = spec.width || A4.width;
  const height = spec.height || A4.height;
  const started = Date.now();

  const svg = compose(spec);
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width, height, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><body style="margin:0;background:#fff">${svg}</body></html>`, { waitUntil: 'load' });
    const buffer = Buffer.from(await page.screenshot({ type: 'jpeg', quality, clip: { x: 0, y: 0, width, height } }));
    if (out) {
      fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
      fs.writeFileSync(out, buffer);
    }
    return {
      file: out,
      bytes: buffer.length,
      ms: Date.now() - started,
      dataUri: `data:image/jpeg;base64,${buffer.toString('base64')}`,
    };
  } finally {
    await browser.close();
  }
}

module.exports = { compose, bake, loadCatalog, createContext, A4 };
