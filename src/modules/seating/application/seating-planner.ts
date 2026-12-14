/**
 * Distribuição de convidados por mesas com regras de afinidade.
 *
 * Regras, por ordem de força:
 *  1. Capacidade: nunca se ultrapassa (o acompanhante ocupa lugar).
 *  2. APART: dois convidados incompatíveis nunca ficam na mesma mesa por decisão do planeador.
 *     Se não houver mesa possível, o convidado fica por sentar e o casal decide.
 *  3. TOGETHER: quem deve ficar junto vai para a mesma mesa sempre que couber.
 *  4. familyGroup: o mesmo grupo fica junto, com menos peso do que uma regra explícita.
 *
 * Funções puras, sem base de dados, para poderem ser testadas e usadas em pré-visualização.
 */

export type RuleKind = 'TOGETHER' | 'APART';

export interface PlannerGuest {
  id: string;
  /** 1, ou 2 com acompanhante. */
  seats: number;
  familyGroup?: string | null;
  /** Mesa atual. Os convidados fixos mantêm-na; os móveis podem mudar. */
  tableId: string | null;
}

export interface PlannerTable {
  id: string;
  capacity: number;
}

export interface PlannerRule {
  a: string;
  b: string;
  kind: RuleKind;
}

export interface PlanInput {
  tables: PlannerTable[];
  /** Convidados a sentar (ou a reorganizar). */
  movable: PlannerGuest[];
  /** Convidados que ficam onde estão, mas contam para lugares e regras. */
  fixed: PlannerGuest[];
  rules: PlannerRule[];
}

export interface PlanResult {
  /** Mesa final de cada convidado móvel (null = ficou por sentar). */
  assignment: Map<string, string | null>;
  unplaced: string[];
  /** Pares APART que acabam na mesma mesa (só acontece entre convidados fixos). */
  conflicts: Array<[string, string]>;
  /** Pares TOGETHER sentados em mesas diferentes, ou com um deles por sentar. */
  separated: Array<[string, string]>;
  togetherKept: number;
  togetherTotal: number;
}

export const SCORE_TOGETHER = 10;
export const SCORE_FAMILY = 3;
const MAX_IMPROVEMENT_PASSES = 6;

const familyKey = (guest: PlannerGuest) => guest.familyGroup?.trim().toLowerCase() || null;

/** Vizinhos de cada convidado por tipo de regra. */
function indexRules(rules: PlannerRule[]) {
  const together = new Map<string, Set<string>>();
  const apart = new Map<string, Set<string>>();
  const add = (map: Map<string, Set<string>>, x: string, y: string) => {
    if (!map.has(x)) map.set(x, new Set());
    map.get(x)!.add(y);
  };
  for (const rule of rules) {
    if (rule.a === rule.b) continue;
    const map = rule.kind === 'APART' ? apart : together;
    add(map, rule.a, rule.b);
    add(map, rule.b, rule.a);
  }
  return { together, apart };
}

/** Pontuação de um conjunto de pessoas sentadas à mesma mesa (só pares, sem capacidade). */
export function pairScore(
  members: PlannerGuest[],
  together: Map<string, Set<string>>,
  apart: Map<string, Set<string>>,
): number {
  let score = 0;
  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const x = members[i];
      const y = members[j];
      if (apart.get(x.id)?.has(y.id)) score -= 1000;
      if (together.get(x.id)?.has(y.id)) score += SCORE_TOGETHER;
      const fx = familyKey(x);
      if (fx && fx === familyKey(y)) score += SCORE_FAMILY;
    }
  }
  return score;
}

export function planSeating(input: PlanInput): PlanResult {
  const { together, apart } = indexRules(input.rules);
  const guestById = new Map<string, PlannerGuest>([...input.fixed, ...input.movable].map((g) => [g.id, g]));
  const movableIds = new Set(input.movable.map((g) => g.id));

  // Ocupação de cada mesa: começa pelos convidados fixos
  const occupants = new Map<string, Set<string>>(input.tables.map((t) => [t.id, new Set<string>()]));
  const free = new Map<string, number>(input.tables.map((t) => [t.id, t.capacity]));
  const where = new Map<string, string | null>();

  const seat = (guestId: string, tableId: string) => {
    occupants.get(tableId)!.add(guestId);
    free.set(tableId, free.get(tableId)! - guestById.get(guestId)!.seats);
    where.set(guestId, tableId);
  };
  const unseat = (guestId: string) => {
    const tableId = where.get(guestId);
    if (!tableId) return;
    occupants.get(tableId)!.delete(guestId);
    free.set(tableId, free.get(tableId)! + guestById.get(guestId)!.seats);
    where.set(guestId, null);
  };

  for (const guest of input.fixed) {
    if (guest.tableId && occupants.has(guest.tableId)) seat(guest.id, guest.tableId);
  }

  const clashes = (ids: string[], tableId: string) =>
    ids.some((id) => [...(apart.get(id) ?? [])].some((other) => occupants.get(tableId)!.has(other)));

  /** Atração de um grupo por uma mesa: regras TOGETHER e família com quem já lá está. */
  const affinity = (ids: string[], tableId: string) => {
    let score = 0;
    for (const id of ids) {
      const guest = guestById.get(id)!;
      for (const other of occupants.get(tableId)!) {
        if (together.get(id)?.has(other)) score += SCORE_TOGETHER;
        const family = familyKey(guest);
        if (family && family === familyKey(guestById.get(other)!)) score += SCORE_FAMILY;
      }
    }
    return score;
  };

  const maxCapacity = Math.max(0, ...input.tables.map((t) => t.capacity));
  const clusters = buildClusters(input.movable, together, apart, maxCapacity);

  // Mais difíceis primeiro: mais incompatibilidades, depois mais lugares
  const difficulty = (ids: string[]) => ids.reduce((n, id) => n + (apart.get(id)?.size ?? 0), 0);
  const seatsOf = (ids: string[]) => ids.reduce((n, id) => n + guestById.get(id)!.seats, 0);
  const queue = clusters.sort((x, y) => difficulty(y) - difficulty(x) || seatsOf(y) - seatsOf(x));

  const unplaced: string[] = [];
  while (queue.length) {
    const ids = queue.shift()!;
    const needed = seatsOf(ids);
    const candidates = input.tables
      .filter((t) => free.get(t.id)! >= needed && !clashes(ids, t.id))
      .map((t) => ({ id: t.id, score: affinity(ids, t.id) * 100 - (free.get(t.id)! - needed) }));

    if (candidates.length) {
      const best = candidates.reduce((a, b) => (b.score > a.score ? b : a));
      ids.forEach((id) => seat(id, best.id));
    } else if (ids.length > 1) {
      // O grupo não cabe inteiro sem conflitos: tenta-se um a um, a seguir
      queue.unshift(...ids.map((id) => [id]));
    } else {
      unplaced.push(ids[0]);
      where.set(ids[0], null);
    }
  }

  improveBySwaps(input.tables, movableIds, guestById, occupants, free, where, together, apart);

  // Resultado e relatório
  const assignment = new Map<string, string | null>();
  for (const guest of input.movable) assignment.set(guest.id, where.get(guest.id) ?? null);

  const tableOf = (id: string) => where.get(id) ?? null;
  const conflicts: Array<[string, string]> = [];
  const separated: Array<[string, string]> = [];
  let togetherKept = 0;
  let togetherTotal = 0;
  const seen = new Set<string>();
  for (const rule of input.rules) {
    if (!guestById.has(rule.a) || !guestById.has(rule.b) || rule.a === rule.b) continue;
    const key = [rule.a, rule.b].sort().join('|') + rule.kind;
    if (seen.has(key)) continue;
    seen.add(key);
    const ta = tableOf(rule.a);
    const tb = tableOf(rule.b);
    if (rule.kind === 'APART') {
      if (ta && ta === tb) conflicts.push([rule.a, rule.b]);
    } else {
      togetherTotal++;
      if (ta && ta === tb) togetherKept++;
      else separated.push([rule.a, rule.b]);
    }
  }

  return { assignment, unplaced: unplaced.filter((id) => !where.get(id)), conflicts, separated, togetherKept, togetherTotal };
}

/**
 * Junta os convidados móveis em grupos que devem ficar à mesma mesa (regras TOGETHER e familyGroup).
 * Uma ligação que poria dois incompatíveis no mesmo grupo é ignorada. Grupos maiores do que a maior
 * mesa são partidos em pedaços, mantendo juntos os que estão ligados por regras.
 */
function buildClusters(
  movable: PlannerGuest[],
  together: Map<string, Set<string>>,
  apart: Map<string, Set<string>>,
  maxCapacity: number,
): string[][] {
  const parent = new Map<string, string>(movable.map((g) => [g.id, g.id]));
  const members = new Map<string, Set<string>>(movable.map((g) => [g.id, new Set([g.id])]));
  const find = (x: string): string => {
    let root = x;
    while (parent.get(root) !== root) root = parent.get(root)!;
    parent.set(x, root);
    return root;
  };
  const union = (x: string, y: string) => {
    const rx = find(x);
    const ry = find(y);
    if (rx === ry) return;
    const mx = members.get(rx)!;
    const my = members.get(ry)!;
    for (const id of mx) if ([...(apart.get(id) ?? [])].some((other) => my.has(other))) return;
    parent.set(ry, rx);
    my.forEach((id) => mx.add(id));
    members.delete(ry);
  };

  // Regras explícitas primeiro: têm prioridade sobre a família
  for (const guest of movable) {
    for (const other of together.get(guest.id) ?? []) if (parent.has(other)) union(guest.id, other);
  }
  const byFamily = new Map<string, string>();
  for (const guest of movable) {
    const key = familyKey(guest);
    if (!key) continue;
    if (byFamily.has(key)) union(byFamily.get(key)!, guest.id);
    else byFamily.set(key, guest.id);
  }

  const seatsById = new Map(movable.map((g) => [g.id, g.seats]));
  const order = new Map(movable.map((g, i) => [g.id, i]));
  const result: string[][] = [];

  for (const set of members.values()) {
    // Percorre o grupo em largura a partir das regras, para que os ligados fiquem seguidos
    const ids = [...set].sort((a, b) => order.get(a)! - order.get(b)!);
    const visited = new Set<string>();
    const walk: string[] = [];
    for (const start of ids) {
      if (visited.has(start)) continue;
      const stack = [start];
      visited.add(start);
      while (stack.length) {
        const id = stack.shift()!;
        walk.push(id);
        for (const next of together.get(id) ?? []) {
          if (set.has(next) && !visited.has(next)) {
            visited.add(next);
            stack.push(next);
          }
        }
      }
    }

    let chunk: string[] = [];
    let used = 0;
    for (const id of walk) {
      const seats = seatsById.get(id)!;
      if (chunk.length && maxCapacity > 0 && used + seats > maxCapacity) {
        result.push(chunk);
        chunk = [];
        used = 0;
      }
      chunk.push(id);
      used += seats;
    }
    if (chunk.length) result.push(chunk);
  }
  return result;
}

/**
 * Melhoria local: troca dois convidados móveis entre mesas, ou muda um para lugares livres,
 * sempre que a pontuação total sobe e não cria incompatibilidades.
 */
function improveBySwaps(
  tables: PlannerTable[],
  movableIds: Set<string>,
  guestById: Map<string, PlannerGuest>,
  occupants: Map<string, Set<string>>,
  free: Map<string, number>,
  where: Map<string, string | null>,
  together: Map<string, Set<string>>,
  apart: Map<string, Set<string>>,
) {
  const membersOf = (tableId: string, without: string[] = [], plus: string[] = []) => [
    ...[...occupants.get(tableId)!].filter((id) => !without.includes(id)).map((id) => guestById.get(id)!),
    ...plus.map((id) => guestById.get(id)!),
  ];
  const score = (tableId: string, without: string[] = [], plus: string[] = []) =>
    pairScore(membersOf(tableId, without, plus), together, apart);

  for (let pass = 0; pass < MAX_IMPROVEMENT_PASSES; pass++) {
    let improved = false;
    const seated = [...movableIds].filter((id) => where.get(id));

    for (const g of seated) {
      const from = where.get(g)!;
      const gSeats = guestById.get(g)!.seats;
      const baseFrom = score(from);

      for (const table of tables) {
        const to = table.id;
        if (to === from) continue;
        const baseTo = score(to);

        // Mudar para lugares livres
        if (free.get(to)! >= gSeats) {
          const delta = score(from, [g]) + score(to, [], [g]) - baseFrom - baseTo;
          if (delta > 0) {
            occupants.get(from)!.delete(g);
            occupants.get(to)!.add(g);
            free.set(from, free.get(from)! + gSeats);
            free.set(to, free.get(to)! - gSeats);
            where.set(g, to);
            improved = true;
            break;
          }
        }

        // Trocar com alguém móvel da outra mesa que ocupe os mesmos lugares
        let swapped = false;
        for (const h of occupants.get(to)!) {
          if (!movableIds.has(h) || guestById.get(h)!.seats !== gSeats) continue;
          const delta = score(from, [g], [h]) + score(to, [h], [g]) - baseFrom - baseTo;
          if (delta > 0) {
            occupants.get(from)!.delete(g);
            occupants.get(to)!.delete(h);
            occupants.get(from)!.add(h);
            occupants.get(to)!.add(g);
            where.set(g, to);
            where.set(h, from);
            improved = true;
            swapped = true;
            break;
          }
        }
        if (swapped) break;
      }
    }
    if (!improved) break;
  }
}

/** Ordena o par para a chave única da base de dados (guestAId < guestBId). */
export function orderedPair(x: string, y: string): [string, string] {
  return x < y ? [x, y] : [y, x];
}
