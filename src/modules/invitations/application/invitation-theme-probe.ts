/**
 * Corre dentro do Chromium, sobre um convite já desenhado com dados de amostra.
 * Lê o estilo real do convite (tipos de letra, cores) e esconde o texto e o QR Code, para que
 * a captura que se segue mostre só a arte do modelo: fundo, molduras e ornamentos.
 *
 * É uma função isolada (sem imports) porque o Puppeteer a serializa e a executa na página.
 */
export interface ProbedStyle {
  fontFamily: string;
  color: string;
  fontStyle: string;
  fontWeight: string;
  letterSpacing: string;
  textTransform: string;
  fontSize: string;
}

export interface ProbeResult {
  names: ProbedStyle | null;
  body: ProbedStyle | null;
  label: ProbedStyle | null;
  accent: string | null;
  pageBackground: string | null;
  fontLinks: string[];
}

export const PROBE_MARKERS = {
  name1: 'Mariana',
  name2: 'Sebastião',
  venue: 'Quinta das Acácias',
  time: '16h30',
} as const;

export function probeInvitation(markers: typeof PROBE_MARKERS): ProbeResult {
  const style = (el: Element | null): ProbedStyle | null => {
    if (!el) return null;
    const cs = getComputedStyle(el);
    return {
      fontFamily: cs.fontFamily,
      color: cs.color,
      fontStyle: cs.fontStyle,
      fontWeight: cs.fontWeight,
      letterSpacing: cs.letterSpacing,
      textTransform: cs.textTransform,
      fontSize: cs.fontSize,
    };
  };

  /** O elemento mais interior cujo texto contém a marca. */
  const deepest = (text: string): Element | null => {
    let found: Element | null = null;
    document.body.querySelectorAll('*').forEach((el) => {
      if (el.textContent?.includes(text) && !['SCRIPT', 'STYLE'].includes(el.tagName)) found = el;
    });
    return found;
  };

  const nameEl = deepest(markers.name1);
  const venueEl = deepest(markers.venue);
  const timeEl = deepest(markers.time);

  // Destaque: o "&" ou "e" entre os nomes, quando tem cor própria
  let accent: string | null = null;
  const namesBox = nameEl?.parentElement;
  if (namesBox) {
    namesBox.querySelectorAll('*').forEach((el) => {
      const t = (el.textContent ?? '').trim();
      if (!accent && (t === '&' || t === 'e' || t === 'E') && getComputedStyle(el).color !== getComputedStyle(nameEl!).color) {
        accent = getComputedStyle(el).color;
      }
    });
  }

  // Etiquetas ("Cerimónia", "Receção"): procura pelo texto
  let labelEl: Element | null = null;
  document.body.querySelectorAll('*').forEach((el) => {
    const t = (el.textContent ?? '').trim().toLowerCase();
    if (!labelEl && el.children.length === 0 && (t === 'cerimónia' || t === 'cerimonia' || t === 'receção' || t === 'rececao')) labelEl = el;
  });

  const fontLinks = Array.from(document.querySelectorAll('link[href*="fonts.googleapis.com/css"]')).map(
    (l) => (l as HTMLLinkElement).href,
  );

  // ---- Deixar só a arte ----
  const page = { w: document.documentElement.clientWidth, h: document.documentElement.scrollHeight };
  const pageArea = page.w * page.h;
  const hasOwnText = (el: Element) =>
    Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '');
  const hasContent = (el: Element) => (el.textContent ?? '').trim() !== '' || el.querySelector('img, a, input, button') !== null;
  const area = (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.width * r.height;
  };

  const hide = (el: Element) => ((el as HTMLElement).style.setProperty('visibility', 'hidden', 'important'));

  const strip = (el: Element) => {
    for (const child of Array.from(el.children)) {
      const tag = child.tagName;
      if (tag === 'IMG' || tag === 'A' || tag === 'BUTTON') {
        hide(child);
        continue;
      }
      if (tag === 'svg' || tag === 'SVG') {
        // SVG com texto escrito lá dentro é conteúdo; sem texto é ornamento
        if ((child.textContent ?? '').trim() !== '') hide(child);
        continue;
      }
      if (!hasContent(child)) continue; // ornamento, moldura, filete: fica
      // Caixas pequenas com conteúdo (bilhete do QR, cartões) saem inteiras
      if (area(child) < pageArea * 0.35 && (child.querySelector('img') || hasOwnText(child))) {
        hide(child);
        continue;
      }
      if (hasOwnText(child)) {
        // Texto solto ao lado de outros elementos: esconde o texto e continua pelos filhos
        (child as HTMLElement).style.setProperty('color', 'transparent', 'important');
        (child as HTMLElement).style.setProperty('text-shadow', 'none', 'important');
        (child as HTMLElement).style.setProperty('-webkit-text-stroke', '0', 'important');
      }
      strip(child);
    }
  };
  // Caixas do texto, medidas antes de o esconder
  const textBoxes: DOMRect[] = [];
  document.body.querySelectorAll('*').forEach((el) => {
    if (hasOwnText(el) && !['STYLE', 'SCRIPT', 'TITLE'].includes(el.tagName)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) textBoxes.push(r);
    }
  });

  strip(document.body);

  // Faixas e caixas por trás de um texto, e filetes colados a ele, acompanhavam o texto: saem também.
  // A arte longe do texto (flores dos cantos, molduras da página) fica.
  const overlap = (a: DOMRect, b: DOMRect) =>
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const near = (a: DOMRect, b: DOMRect, gap: number) =>
    a.left - gap < b.right && a.right + gap > b.left && a.top - gap < b.bottom && a.bottom + gap > b.top;
  document.body.querySelectorAll('*').forEach((el) => {
    if (el.closest('defs') || ['defs', 'stop'].includes(el.tagName)) return;
    const r = el.getBoundingClientRect();
    const a = r.width * r.height;
    if (r.width === 0 && r.height === 0) return;
    if (a > pageArea * 0.2) return;
    const thin = r.height <= 4 || r.width <= 4;
    const behindText = textBoxes.some((t) => overlap(r, t) > 0.5 * t.width * t.height);
    const besideText = thin && textBoxes.some((t) => near(r, t, 24));
    if (behindText || besideText) hide(el);
  });

  // Filetes e divisórias: os curtos saem sempre; os compridos saem quando estão na zona central, onde
  // a página põe os nomes. As molduras ficam junto às margens e não são tocadas.
  const central = (r: DOMRect) =>
    r.top > page.h * 0.12 && r.bottom < page.h * 0.88 && r.left > page.w * 0.06 && r.right < page.w * 0.94;
  document.body.querySelectorAll('*').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (getComputedStyle(el).visibility === 'hidden') return;
    const short = (r.height > 0 && r.height <= 3 && r.width < page.w * 0.5) || (r.width > 0 && r.width <= 3 && r.height < page.h * 0.3);
    if (short && el.children.length === 0 && el.tagName !== 'path') {
      hide(el);
      return;
    }
    const thick = Math.min(r.width, r.height);
    const long = Math.max(r.width, r.height);
    const line = thick > 0 && thick <= 8 && long >= 24 && el.querySelectorAll('*').length <= 3;
    // Divisórias desenhadas (SVG estreito e comprido, com pontos ou losangos)
    const divider = thick > 0 && thick <= 20 && long / thick >= 8;
    if ((line || divider) && central(r)) hide(el);
  });

  const bodyBg = getComputedStyle(document.body).backgroundColor;
  return {
    names: style(nameEl),
    body: style(venueEl ?? timeEl),
    label: style(labelEl),
    accent,
    pageBackground: bodyBg && bodyBg !== 'rgba(0, 0, 0, 0)' ? bodyBg : null,
    fontLinks,
  };
}
