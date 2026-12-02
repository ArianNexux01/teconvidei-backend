/**
 * Galeria: desenha cada primitiva do catálogo num cartão, para a avaliar à vista.
 *
 *   node scripts/template-art/gallery.js --out <pasta> [--only peony,rose] [--module flowers] [--per-page 12] [--cols 4]
 *
 * Grava gallery-1.png, gallery-2.png, ... na pasta indicada.
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require(path.join(__dirname, '../../node_modules/puppeteer'));
const { compose, loadCatalog } = require('./compose');

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

(async () => {
  const out = path.resolve(arg('out', path.join(__dirname, '../../.template-art-gallery')));
  const only = arg('only', '') ? arg('only', '').split(',') : null;
  const moduleFilter = arg('module', '');
  const perPage = Number(arg('per-page', '12'));
  const cols = Number(arg('cols', '4'));
  fs.mkdirSync(out, { recursive: true });

  const registry = loadCatalog();
  const names = Object.keys(registry)
    .filter((n) => !n.startsWith('debug-'))
    .filter((n) => (only ? only.includes(n) : true))
    .filter((n) => (moduleFilter ? registry[n].module.startsWith(moduleFilter) : true))
    .sort();

  if (names.length === 0) {
    console.log('Nenhuma primitiva encontrada.');
    return;
  }

  const cards = names.map((name, index) => {
    const entry = registry[name];
    const preview = entry.preview || { w: 360, h: 360, bg: '#fbf6f1' };
    const spec = {
      width: preview.w,
      height: preview.h,
      background: preview.bg || '#fbf6f1',
      layers: [{ type: name, x: preview.w / 2, y: preview.h / 2, seed: 7, ...(preview.layer || {}) }],
    };
    const svg = compose(spec, { idPrefix: `g${index}-` });
    return `<figure style="margin:0"><div style="width:${preview.w}px;height:${preview.h}px;overflow:hidden;border:1px solid #ccc">${svg}</div><figcaption>${name} <small style="color:#888">${entry.module}</small></figcaption></figure>`;
  });

  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    for (let p = 0; p * perPage < cards.length; p++) {
      const slice = cards.slice(p * perPage, (p + 1) * perPage);
      const page = await browser.newPage();
      await page.setViewport({ width: cols * 400 + 40, height: 800 });
      await page.setContent(
        `<!doctype html><body style="margin:0;padding:20px;background:#e9e6e1;font:13px sans-serif;display:grid;grid-template-columns:repeat(${cols},auto);gap:20px;align-items:start;justify-content:start">${slice.join('')}</body>`,
        { waitUntil: 'load' },
      );
      const file = path.join(out, `gallery-${p + 1}.png`);
      await page.screenshot({ path: file, fullPage: true });
      await page.close();
      console.log(file, `(${slice.length} primitivas)`);
    }
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
