import { escapeHtml } from '@shared/utils/escape-html';

/** HTML do livro de vozes e dos cartões de mesa, para o Chromium transformar em PDF. */

export interface BookPage {
  authorName: string;
  tableName: string | null;
  transcript: string | null;
  photoDataUrl: string | null;
  qrDataUrl: string;
}

export interface BookData {
  coupleName1: string;
  coupleName2: string;
  dateLabel: string | null;
  pages: BookPage[];
  /** Pré-visualização: marca de água em todas as páginas. */
  preview: boolean;
}

const BRAND = '#A83A5A';
const INK = '#2B2321';
const SOFT = '#7A6A66';

const baseCss = `
  @page { size: A5; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: Georgia, 'Times New Roman', serif; color: ${INK}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { width: 148mm; height: 210mm; position: relative; overflow: hidden; page-break-after: always; background: #FFFCFA; }
  .page:last-child { page-break-after: auto; }
  .watermark { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; }
  .watermark span { transform: rotate(-35deg); font: 700 30pt Arial, sans-serif; letter-spacing: 6px; color: rgba(168, 58, 90, 0.13); }
`;

/** Texto muito longo encolhe para caber numa página. */
function transcriptSize(text: string): string {
  const n = text.length;
  if (n > 1400) return '9pt';
  if (n > 900) return '10pt';
  if (n > 500) return '11.5pt';
  return '13pt';
}

export function renderBookHtml(data: BookData): string {
  const couple = `${escapeHtml(data.coupleName1)} <span class="amp">&amp;</span> ${escapeHtml(data.coupleName2)}`;
  const mark = data.preview ? '<div class="watermark"><span>PRÉ-VISUALIZAÇÃO</span></div>' : '';

  const cover = `
    <section class="page cover">
      <div class="frame">
        <p class="kicker">Livro de vozes</p>
        <h1>${couple}</h1>
        ${data.dateLabel ? `<p class="date">${escapeHtml(data.dateLabel)}</p>` : ''}
        <p class="intro">As palavras de quem esteve connosco. Aponte a câmara do telemóvel ao código de cada página para ouvir a voz original.</p>
        <p class="count">${data.pages.length} ${data.pages.length === 1 ? 'mensagem' : 'mensagens'}</p>
      </div>
      ${mark}
    </section>`;

  const pages = data.pages
    .map((page) => {
      const text = page.transcript?.trim();
      return `
    <section class="page message">
      ${page.photoDataUrl ? `<div class="photo" style="background-image:url('${page.photoDataUrl}')"></div>` : '<div class="ornament">&#10087;</div>'}
      <div class="body ${page.photoDataUrl ? '' : 'no-photo'}">
        ${
          text
            ? `<blockquote style="font-size:${transcriptSize(text)}">${escapeHtml(text).replace(/\n/g, '<br>')}</blockquote>`
            : '<p class="no-text">Uma mensagem para ouvir.</p>'
        }
        <div class="footer">
          <div>
            <p class="author">${escapeHtml(page.authorName)}</p>
            ${page.tableName ? `<p class="table">${escapeHtml(page.tableName)}</p>` : ''}
          </div>
          <div class="qr">
            <img src="${page.qrDataUrl}" alt="">
            <span>Ouvir</span>
          </div>
        </div>
      </div>
      ${mark}
    </section>`;
    })
    .join('');

  return `<!DOCTYPE html><html lang="pt"><head><meta charset="utf-8"><style>
    ${baseCss}
    .cover .frame { position: absolute; inset: 12mm; border: 1px solid ${BRAND}55; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 14mm; }
    .kicker { font: 600 8pt Arial, sans-serif; letter-spacing: 4px; text-transform: uppercase; color: ${SOFT}; margin: 0; }
    h1 { font-size: 30pt; font-weight: 400; line-height: 1.15; margin: 8mm 0 4mm; }
    .amp { color: ${BRAND}; font-style: italic; }
    .date { margin: 0; color: ${SOFT}; font-size: 11pt; }
    .intro { margin: 14mm 0 0; font-size: 10pt; line-height: 1.6; color: ${SOFT}; max-width: 90mm; }
    .count { margin: 6mm 0 0; font: 600 8pt Arial, sans-serif; letter-spacing: 2px; text-transform: uppercase; color: ${BRAND}; }
    .message .photo { height: 92mm; background-size: cover; background-position: center; }
    .message .ornament { height: 30mm; display: flex; align-items: flex-end; justify-content: center; font-size: 22pt; color: ${BRAND}; }
    .message .body { position: absolute; left: 0; right: 0; bottom: 0; top: 92mm; padding: 9mm 12mm 10mm; display: flex; flex-direction: column; }
    .message .body.no-photo { top: 30mm; }
    blockquote { margin: 0; flex: 1; line-height: 1.55; font-style: italic; overflow: hidden; }
    .no-text { flex: 1; margin: 0; color: ${SOFT}; font-style: italic; }
    .footer { display: flex; align-items: flex-end; justify-content: space-between; gap: 6mm; border-top: 1px solid ${BRAND}33; padding-top: 4mm; }
    .author { margin: 0; font-size: 13pt; }
    .table { margin: 1mm 0 0; font: 8pt Arial, sans-serif; letter-spacing: 1px; text-transform: uppercase; color: ${SOFT}; }
    .qr { text-align: center; }
    .qr img { width: 22mm; height: 22mm; display: block; }
    .qr span { font: 600 6.5pt Arial, sans-serif; letter-spacing: 2px; text-transform: uppercase; color: ${BRAND}; }
  </style></head><body>${cover}${pages}</body></html>`;
}

export interface QrCard {
  tableName: string;
  qrDataUrl: string;
}

/** Cartões para pôr nas mesas: quatro por folha A4, para recortar. */
export function renderQrCardsHtml(coupleName1: string, coupleName2: string, cards: QrCard[]): string {
  const couple = `${escapeHtml(coupleName1)} &amp; ${escapeHtml(coupleName2)}`;
  const items = cards
    .map(
      (card) => `
      <div class="card">
        <p class="kicker">${couple}</p>
        <h2>Deixe-nos uma mensagem de voz</h2>
        <img src="${card.qrDataUrl}" alt="">
        <p class="how">Aponte a câmara do telemóvel ao código e grave. Não precisa de instalar nada.</p>
        <p class="table">${escapeHtml(card.tableName)}</p>
      </div>`,
    )
    .join('');

  return `<!DOCTYPE html><html lang="pt"><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 10mm; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #fff; font-family: Georgia, serif; color: ${INK}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0; }
    .card { height: 138mm; border: 1px dashed #D6C7B4; padding: 10mm; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; page-break-inside: avoid; }
    .kicker { margin: 0; font: 600 7.5pt Arial, sans-serif; letter-spacing: 3px; text-transform: uppercase; color: ${SOFT}; }
    h2 { margin: 4mm 0 5mm; font-size: 16pt; font-weight: 400; line-height: 1.25; }
    img { width: 52mm; height: 52mm; }
    .how { margin: 5mm 0 0; font-size: 9pt; line-height: 1.5; color: ${SOFT}; max-width: 70mm; }
    .table { margin: 4mm 0 0; font: 600 9pt Arial, sans-serif; letter-spacing: 2px; text-transform: uppercase; color: ${BRAND}; }
  </style></head><body><div class="grid">${items}</div></body></html>`;
}
