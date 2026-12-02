/**
 * Pré-visualização dos modelos de convite: renderiza cada modelo exatamente como o envio real
 * (mesmo renderizador, mesmo Chromium) e grava um PNG A4, indicando também quantas páginas tem o PDF.
 *
 * Uso (na pasta backend):
 *   npx ts-node --transpile-only scripts/preview-templates.ts <modelo...|all> [--variant a,b] [--out pasta] [--scale 1.5]
 *
 * Variantes (--variant, por omissão "short"):
 *   short       dados curtos e normais
 *   long        nomes, locais e mensagem muito longos (teste de overflow)
 *   minimal     sem traje, sem moradas e sem mensagem (os campos opcionais vazios)
 *   parents     com os nomes dos pais preenchidos
 */
import * as fs from 'fs';
import * as path from 'path';
import * as QRCode from 'qrcode';
import * as puppeteer from 'puppeteer';
import { InvitationPDFData, renderInvitationTemplate } from '../src/modules/invitations/application/invitation-template-renderer';

const TEMPLATES_DIR = path.join(__dirname, '../src/modules/invitations/application/templates');

const base: InvitationPDFData = {
  guestName: 'Ana Costa',
  coupleName1: 'Mariana',
  coupleName2: 'Paulo',
  weddingDate: new Date(2027, 2, 20),
  ceremonyTime: '15:00',
  ceremonyVenue: 'Igreja de São Paulo',
  ceremonyAddress: 'Rua da Missão, 120, Luanda',
  ceremonyGoogleMapsLink: 'https://maps.google.com/?q=Luanda',
  receptionTime: '18:00',
  receptionVenue: 'Salão Jardim das Acácias',
  receptionAddress: 'Avenida 4 de Fevereiro, 45, Luanda',
  receptionGoogleMapsLink: 'https://maps.google.com/?q=Luanda',
  customMessage: 'Será uma honra partilhar este dia tão especial convosco.',
  dressCode: 'Traje social',
  rsvpUrl: 'https://convideite.com/rsvp/exemplo',
  inviteCode: 'K7M-29X',
};

const VARIANTS: Record<string, InvitationPDFData> = {
  short: base,
  long: {
    ...base,
    guestName: 'Maria Conceição Albuquerque Fernandes de Almeida',
    coupleName1: 'Maria Fernanda Albuquerque',
    coupleName2: 'João Pedro Albuquerque Neto',
    ceremonyVenue: 'Igreja Paroquial de Nossa Senhora da Conceição e Santo António',
    ceremonyAddress: 'Rua Doutor António Agostinho Neto, número 1234, bairro Maianga, Luanda, Angola',
    receptionVenue: 'Salão de Festas e Jardins do Complexo Turístico Palmeiras do Atlântico',
    receptionAddress: 'Estrada de Catete, quilómetro 14, Talatona, Luanda, Angola',
    dressCode: 'Traje de gala: fato escuro para os cavalheiros e vestido comprido para as senhoras',
    customMessage:
      'Com o coração cheio de alegria, convidamos a si e à sua família para celebrar connosco o dia em que vamos unir as nossas vidas. A sua presença é o presente mais precioso que podemos receber. Contamos consigo para tornar este dia inesquecível.',
  },
  minimal: {
    ...base,
    ceremonyAddress: '',
    receptionAddress: '',
    dressCode: '',
    customMessage: '',
    ceremonyGoogleMapsLink: undefined,
    receptionGoogleMapsLink: undefined,
  },
  parents: {
    ...base,
    parents: ['Joaquim Fernandes', 'Helena Fernandes', 'Manuel Domingos', 'Teresa Domingos'],
  },
};

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

async function main() {
  const flagsWithValue = new Set(['--variant', '--out', '--scale']);
  const names: string[] = [];
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i];
    if (flagsWithValue.has(a)) i++;
    else if (!a.startsWith('--')) names.push(a);
  }

  const available = fs.readdirSync(TEMPLATES_DIR).filter((f) => f.endsWith('.html')).map((f) => f.replace(/\.html$/, ''));
  const selected = names.length === 0 || names.includes('all') ? available : names;
  const variants = arg('variant', 'short').split(',').map((v) => v.trim());
  const out = path.resolve(arg('out', path.join(__dirname, '../../.template-previews')));
  const scale = Number(arg('scale', '1.5'));
  fs.mkdirSync(out, { recursive: true });

  const qr = await QRCode.toDataURL('https://convideite.com/validate-invite/exemplo', {
    errorCorrectionLevel: 'H',
    width: 400,
    margin: 1,
  });

  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  let problems = 0;

  try {
    for (const name of selected) {
      const file = path.join(TEMPLATES_DIR, `${name}.html`);
      if (!fs.existsSync(file)) {
        console.log(`${name}: ficheiro não encontrado`);
        problems++;
        continue;
      }
      const source = fs.readFileSync(file, 'utf8');

      // Variáveis desconhecidas ficariam visíveis no convite
      const unknown = [...source.matchAll(/\{\{(?!#if |\/if)([^}]+)\}\}/g)].map((m) => m[1]).filter((v) => !/^[a-zA-Z0-9]+$/.test(v) || !isKnown(v));
      if (unknown.length) {
        console.log(`${name}: variáveis desconhecidas: ${[...new Set(unknown)].join(', ')}`);
        problems++;
      }

      for (const variant of variants) {
        const data = VARIANTS[variant];
        if (!data) {
          console.log(`variante desconhecida: ${variant}`);
          problems++;
          continue;
        }

        const html = renderInvitationTemplate(source, data, qr, data.ceremonyGoogleMapsLink, data.receptionGoogleMapsLink);
        const page = await browser.newPage();
        try {
          await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: scale });
          const startedAt = Date.now();
          await page.setContent(html, { waitUntil: 'load' });
          await page.evaluate(() => document.fonts.ready);

          const png = path.join(out, `${name}.${variant}.png`);
          await page.screenshot({ path: png, clip: { x: 0, y: 0, width: 794, height: 1123 } });

          const pdf = Buffer.from(await page.pdf({ format: 'A4', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } }));
          const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
          // Tempo de gerar o PDF (carregar + imprimir), e o tamanho: filtros SVG pesados tornam o envio lento
          const renderMs = Date.now() - startedAt;
          const sizeKb = Math.round(pdf.length / 1024);

          // Conteúdo que passa dos limites da página (cortado por overflow hidden)
          const overflow = await page.evaluate(() => {
            const w = 794;
            const h = 1123;
            return [...document.body.querySelectorAll('*')]
              .filter((el) => {
                const r = el.getBoundingClientRect();
                const cs = getComputedStyle(el);
                if (cs.position === 'fixed' || cs.display === 'none' || r.width === 0 || r.height === 0) return false;
                return r.bottom > h + 2 || r.right > w + 2;
              })
              .slice(0, 4)
              .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`);
          });

          const flags = [
            pages !== 1 ? `PDF com ${pages} páginas (deve ter 1)` : '',
            overflow.length ? `fora da página: ${overflow.join(', ')}` : '',
            renderMs > 6000 ? `lento: ${renderMs} ms (máximo 6000)` : '',
            sizeKb > 1500 ? `PDF pesado: ${sizeKb} KB (máximo 1500)` : '',
          ]
            .filter(Boolean)
            .join('; ');
          if (flags) problems++;
          console.log(`${name} [${variant}] ${renderMs}ms ${sizeKb}KB -> ${png}${flags ? `  PROBLEMA: ${flags}` : '  ok'}`);
        } finally {
          await page.close();
        }
      }
    }
  } finally {
    await browser.close();
  }

  process.exit(problems ? 1 : 0);
}

const KNOWN = new Set([
  'guestName', 'coupleName1', 'coupleName2', 'initials', 'dayOfWeek', 'dayNumber', 'monthName', 'monthYear', 'year',
  'ceremonyTime', 'ceremonyVenue', 'ceremonyAddress', 'ceremonyGoogleMapsLink', 'receptionTime', 'receptionVenue',
  'receptionAddress', 'receptionGoogleMapsLink', 'customMessage', 'dressCode', 'qrcodeDataUrl', 'rsvpUrl', 'inviteCode',
  'parent1Name1', 'parent1Name2', 'parent2Name1', 'parent2Name2', 'nameLength', 'textLength',
]);
const isKnown = (v: string) => KNOWN.has(v);

main().catch((error) => {
  console.error(error);
  process.exit(2);
});
