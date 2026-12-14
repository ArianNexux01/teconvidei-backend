/**
 * Lê o texto livre do RSVP ("Gostava de ficar com a tia Rosa e o Paulo Neto") e encontra, na lista
 * de convidados do evento, quem foi mencionado. O convidado nunca vê a lista: a correspondência é
 * feita no servidor e só o casal vê as sugestões.
 */

export interface WishCandidate {
  id: string;
  firstName: string;
  lastName: string;
}

/** Minúsculas, sem acentos e sem pontuação. */
export function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Palavras com menos de 3 letras ("da", "de", "e") não identificam ninguém. */
const meaningful = (name: string) => normalizeName(name).split(' ').filter((word) => word.length >= 3);

/**
 * Convidados mencionados no texto. Conta como mencionado quem tem o primeiro nome e um dos apelidos
 * no texto, ou quem tem um primeiro nome que mais ninguém do evento tem.
 */
export function matchWish(wish: string, candidates: WishCandidate[], selfId?: string): string[] {
  const words = new Set(normalizeName(wish).split(' '));
  if (words.size === 0) return [];

  const others = candidates.filter((c) => c.id !== selfId);
  const firstNameCount = new Map<string, number>();
  for (const c of others) {
    const first = meaningful(c.firstName)[0];
    if (first) firstNameCount.set(first, (firstNameCount.get(first) ?? 0) + 1);
  }

  const matches: string[] = [];
  for (const c of others) {
    const [first, ...rest] = meaningful(`${c.firstName} ${c.lastName}`);
    if (!first || !words.has(first)) continue;
    const surnames = rest.filter((word) => word !== first);
    const bySurname = surnames.some((word) => words.has(word));
    const uniqueFirst = firstNameCount.get(first) === 1;
    if (bySurname || uniqueFirst) matches.push(c.id);
  }

  return matches.slice(0, 10);
}
