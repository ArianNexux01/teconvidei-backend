import { ProbeResult, ProbedStyle } from './invitation-theme-probe';

/** Estilo de texto pronto a usar em CSS. */
export interface ThemeText {
  fontFamily: string;
  color: string;
  fontStyle: string;
  fontWeight: string;
  textTransform: string;
  /** Espaçamento entre letras em em, para não depender do tamanho do texto. */
  letterSpacing: string;
}

/** O aspeto do convite, traduzido para a página pública do evento. */
export interface PublicTheme {
  fontLinks: string[];
  /** Cor de fundo dominante do convite, a usar como fundo da página. */
  background: string;
  isDark: boolean;
  names: ThemeText;
  body: ThemeText;
  label: ThemeText;
  accent: string;
}

type Rgb = [number, number, number];

/** Aceita rgb()/rgba() (como o Chromium devolve) e #rrggbb. Cores transparentes contam como ausentes. */
export function parseColor(value: string | null | undefined): Rgb | null {
  if (!value) return null;
  const rgb = value.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+%?))?\s*\)/i);
  if (rgb) {
    const alpha = rgb[4] === undefined ? 1 : rgb[4].endsWith('%') ? parseFloat(rgb[4]) / 100 : parseFloat(rgb[4]);
    if (alpha < 0.5) return null;
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }
  const hex = value.trim().match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  return null;
}

export const toCss = ([r, g, b]: Rgb) => `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;

/** Luminância relativa (WCAG). */
export function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const INK_LIGHT: Rgb = [43, 35, 32];
const INK_DARK: Rgb = [248, 243, 236];
const SERIF = 'Georgia, "Times New Roman", serif';

/** A primeira cor da lista que se lê sobre o fundo; senão, tinta escura ou clara conforme o fundo. */
function readable(background: Rgb, minimum: number, ...candidates: (Rgb | null)[]): Rgb {
  for (const c of candidates) if (c && contrast(c, background) >= minimum) return c;
  return luminance(background) < 0.25 ? INK_DARK : INK_LIGHT;
}

function letterSpacingEm(style: ProbedStyle | null): string {
  if (!style) return 'normal';
  const spacing = parseFloat(style.letterSpacing);
  const size = parseFloat(style.fontSize);
  if (!Number.isFinite(spacing) || !Number.isFinite(size) || size <= 0 || spacing === 0) return 'normal';
  // Arredonda e limita: espaçamentos de etiquetas pequenas não ficam exagerados em títulos grandes
  const em = Math.min(Math.max(spacing / size, -0.05), 0.4);
  return `${Math.round(em * 1000) / 1000}em`;
}

function text(style: ProbedStyle | null, color: Rgb, fallbackFamily: string): ThemeText {
  return {
    fontFamily: style?.fontFamily || fallbackFamily,
    color: toCss(color),
    fontStyle: style?.fontStyle === 'italic' ? 'italic' : 'normal',
    fontWeight: style?.fontWeight || '400',
    textTransform: style?.textTransform === 'uppercase' ? 'uppercase' : 'none',
    letterSpacing: letterSpacingEm(style),
  };
}

/**
 * Junta o que se leu no convite com a cor de fundo medida na arte. As cores de texto são as do convite
 * sempre que se leem sobre esse fundo; quando o texto estava numa faixa que a arte já não mostra
 * (letras brancas numa barra escura, por exemplo), passa para uma tinta que se lê.
 */
export function buildPublicTheme(probe: ProbeResult, measuredBackground: string | null): PublicTheme {
  const background = parseColor(measuredBackground) ?? parseColor(probe.pageBackground) ?? [251, 247, 242];
  const namesColor = parseColor(probe.names?.color);
  const bodyColor = parseColor(probe.body?.color);
  const labelColor = parseColor(probe.label?.color);
  const accentColor = parseColor(probe.accent);

  const body = readable(background, 4.5, bodyColor, namesColor);
  const names = readable(background, 3, namesColor, accentColor, body);
  const accent = readable(background, 3, accentColor, labelColor, names);
  const label = readable(background, 3, labelColor, accent);

  return {
    fontLinks: probe.fontLinks.filter((href) => /^https:\/\/fonts\.googleapis\.com\/css/.test(href)),
    background: toCss(background),
    isDark: luminance(background) < 0.25,
    names: text(probe.names, names, SERIF),
    body: text(probe.body, body, SERIF),
    label: text(probe.label, label, SERIF),
    accent: toCss(accent),
  };
}
