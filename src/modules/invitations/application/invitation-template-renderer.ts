import { escapeHtml } from '../../../shared/utils/escape-html';

export interface InvitationPDFData {
  guestName: string;
  coupleName1: string;
  coupleName2: string;
  weddingDate: Date;
  ceremonyTime?: string;
  ceremonyVenue?: string;
  ceremonyAddress?: string;
  ceremonyGoogleMapsLink?: string;
  receptionTime?: string;
  receptionVenue?: string;
  receptionAddress?: string;
  receptionGoogleMapsLink?: string;
  customMessage?: string;
  dressCode?: string;
  /** Nome do modelo (ver a pasta templates). */
  template?: string;
  /** Link de confirmação de presença deste convidado (inclui o token). */
  rsvpUrl?: string;
  /** Código curto do convidado, já formatado (K7M-29X). */
  inviteCode?: string;
  /** Nomes dos pais, por ordem: [pai noivo 1, mãe noivo 1, pai noivo 2, mãe noivo 2]. */
  parents?: string[];
}

/** Os modelos são ficheiros <nome>.html: só nomes simples, nunca caminhos. */
export const TEMPLATE_NAME_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Variáveis que um modelo pode usar com a sintaxe {{nome}}. */
export const TEMPLATE_VARIABLES = [
  'guestName',
  'coupleName1',
  'coupleName2',
  'initials',
  'dayOfWeek',
  'dayNumber',
  'monthName',
  'monthYear',
  'year',
  'ceremonyTime',
  'ceremonyVenue',
  'ceremonyAddress',
  'ceremonyGoogleMapsLink',
  'receptionTime',
  'receptionVenue',
  'receptionAddress',
  'receptionGoogleMapsLink',
  'customMessage',
  'dressCode',
  'qrcodeDataUrl',
  'rsvpUrl',
  'inviteCode',
  'parent1Name1',
  'parent1Name2',
  'parent2Name1',
  'parent2Name2',
  'nameLength',
  'textLength',
] as const;

const DAYS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export function formatInvitationDate(date: Date) {
  return {
    dayOfWeek: DAYS[date.getDay()],
    dayNumber: date.getDate().toString(),
    monthName: MONTHS[date.getMonth()],
    monthYear: `${MONTHS[date.getMonth()]} de ${date.getFullYear()}`,
    year: date.getFullYear().toString(),
  };
}

/** Iniciais do casal, para monogramas. */
export function coupleInitials(name1: string, name2: string): string {
  return `${name1.trim()[0] || ''}${name2.trim()[0] || ''}`;
}

/**
 * O CSS não sabe quão longo é um texto. Estas classes ("short", "medium", "long") deixam os modelos
 * ajustar os tamanhos: nomes curtos podem ser enormes, nomes longos têm de encolher.
 */
export function nameLengthClass(name1: string, name2: string): 'short' | 'medium' | 'long' {
  const longest = Math.max((name1 || '').trim().length, (name2 || '').trim().length);
  return longest <= 12 ? 'short' : longest <= 22 ? 'medium' : 'long';
}

export function textLengthClass(data: InvitationPDFData): 'short' | 'medium' | 'long' {
  const total = [
    data.ceremonyVenue, data.ceremonyAddress, data.receptionVenue, data.receptionAddress, data.dressCode, data.customMessage,
  ].reduce((sum, value) => sum + (value || '').length, 0);
  return total <= 200 ? 'short' : total <= 420 ? 'medium' : 'long';
}

/**
 * Substitui as variáveis de um modelo pelos dados do convite. Função pura, usada pelo envio real
 * e pela ferramenta de pré-visualização, para que ambos mostrem exatamente o mesmo.
 *
 * Todos os valores vêm de utilizadores: são escapados para evitar injeção de HTML no browser que
 * renderiza o PDF. Os links só aceitam http(s).
 */
export function renderInvitationTemplate(
  html: string,
  data: InvitationPDFData,
  qrcodeDataUrl: string,
  ceremonyGoogleMapsLink?: string,
  receptionGoogleMapsLink?: string,
): string {
  const dateInfo = formatInvitationDate(data.weddingDate);
  const rsvpUrl = data.rsvpUrl || `${process.env.FRONTEND_URL || 'http://localhost:3000'}/rsvp`;

  // Nomes dos pais: só se forem fornecidos. Nunca usar nomes de exemplo.
  const [parent1Name1, parent1Name2, parent2Name1, parent2Name2] = [
    data.parents?.[0], data.parents?.[1], data.parents?.[2], data.parents?.[3],
  ].map((name) => name || '');
  const hasParents = [parent1Name1, parent1Name2, parent2Name1, parent2Name2].some(Boolean);

  const esc = (value: string) => escapeHtml(value);
  const safeLink = (value?: string) => (value && /^https?:\/\//i.test(value) ? escapeHtml(value) : '#');

  const replacements: Record<string, string> = {
    '{{guestName}}': esc(data.guestName || ''),
    '{{coupleName1}}': esc(data.coupleName1 || ''),
    '{{coupleName2}}': esc(data.coupleName2 || ''),
    '{{initials}}': esc(coupleInitials(data.coupleName1, data.coupleName2)),
    '{{dayOfWeek}}': dateInfo.dayOfWeek,
    '{{dayNumber}}': dateInfo.dayNumber,
    '{{monthName}}': dateInfo.monthName,
    '{{monthYear}}': dateInfo.monthYear,
    '{{year}}': dateInfo.year,
    '{{ceremonyTime}}': esc(data.ceremonyTime || '16:00'),
    '{{ceremonyVenue}}': esc(data.ceremonyVenue || 'A definir'),
    '{{ceremonyAddress}}': esc(data.ceremonyAddress || ''),
    '{{ceremonyGoogleMapsLink}}': safeLink(ceremonyGoogleMapsLink),
    '{{receptionTime}}': esc(data.receptionTime || '19:00'),
    '{{receptionVenue}}': esc(data.receptionVenue || 'A definir'),
    '{{receptionAddress}}': esc(data.receptionAddress || ''),
    '{{receptionGoogleMapsLink}}': safeLink(receptionGoogleMapsLink),
    '{{customMessage}}': esc(data.customMessage || ''),
    '{{dressCode}}': esc(data.dressCode || ''),
    '{{qrcodeDataUrl}}': qrcodeDataUrl,
    '{{rsvpUrl}}': esc(rsvpUrl),
    '{{inviteCode}}': esc(data.inviteCode || ''),
    '{{parent1Name1}}': esc(parent1Name1),
    '{{parent1Name2}}': esc(parent1Name2),
    '{{parent2Name1}}': esc(parent2Name1),
    '{{parent2Name2}}': esc(parent2Name2),
    '{{nameLength}}': nameLengthClass(data.coupleName1, data.coupleName2),
    '{{textLength}}': textLengthClass(data),
  };

  // Usa split/join (e não replace com string) para que sequências como "$&" ou "$1" presentes
  // nos valores não sejam interpretadas.
  for (const [key, value] of Object.entries(replacements)) {
    html = html.split(key).join(value);
  }

  // Sem nomes dos pais, esconde o bloco em vez de mostrar linhas vazias
  if (!hasParents && html.includes('</head>')) {
    html = html.replace('</head>', () => '<style>.parents{display:none !important}</style></head>');
  }

  // Condicionais: {{#if nome}}...{{/if}} só mostra o bloco se a variável tiver conteúdo.
  // Servem para esconder etiquetas sem valor (por exemplo "Traje:" sem traje). Não aceitam aninhamento.
  html = html.replace(/\{\{#if (\w+)\}\}([\s\S]*?)\{\{\/if\}\}/g, (_, name: string, content: string) => {
    const value = replacements[`{{${name}}}`];
    return value !== undefined && value !== '' && value !== '#' ? content : '';
  });

  return html;
}
