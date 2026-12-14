import { PlannerGuest, planSeating } from './seating-planner';

const g = (id: string, extra: Partial<PlannerGuest> = {}): PlannerGuest => ({ id, seats: 1, tableId: null, ...extra });
const tables = (...capacities: number[]) => capacities.map((capacity, i) => ({ id: `t${i + 1}`, capacity }));

describe('planSeating', () => {
  it('nunca senta incompatíveis juntos, mesmo havendo lugar', () => {
    const result = planSeating({
      tables: tables(4, 4),
      movable: [g('a'), g('b'), g('c')],
      fixed: [],
      rules: [{ a: 'a', b: 'b', kind: 'APART' }],
    });
    expect(result.assignment.get('a')).not.toBe(result.assignment.get('b'));
    expect(result.conflicts).toEqual([]);
  });

  it('deixa por sentar quem só caberia ao lado de um incompatível', () => {
    const result = planSeating({
      tables: tables(4),
      movable: [g('b')],
      fixed: [g('a', { tableId: 't1' })],
      rules: [{ a: 'a', b: 'b', kind: 'APART' }],
    });
    expect(result.unplaced).toEqual(['b']);
  });

  it('junta quem deve ficar junto, mesmo sem grupo em comum', () => {
    const result = planSeating({
      tables: tables(2, 2, 2),
      movable: [g('a'), g('x'), g('y'), g('b')],
      fixed: [],
      rules: [{ a: 'a', b: 'b', kind: 'TOGETHER' }],
    });
    expect(result.assignment.get('a')).toBe(result.assignment.get('b'));
    expect(result.togetherKept).toBe(1);
  });

  it('senta junto de um convidado fixo quem tem regra com ele', () => {
    const result = planSeating({
      tables: tables(4, 4),
      movable: [g('b')],
      fixed: [g('a', { tableId: 't2' })],
      rules: [{ a: 'a', b: 'b', kind: 'TOGETHER' }],
    });
    expect(result.assignment.get('b')).toBe('t2');
  });

  it('a regra "separados" vence a família', () => {
    const result = planSeating({
      tables: tables(4, 4),
      movable: [g('a', { familyGroup: 'Silva' }), g('b', { familyGroup: 'silva' }), g('c', { familyGroup: 'Silva' })],
      fixed: [],
      rules: [{ a: 'a', b: 'b', kind: 'APART' }],
    });
    expect(result.assignment.get('a')).not.toBe(result.assignment.get('b'));
    expect(result.unplaced).toEqual([]);
  });

  it('respeita a capacidade, contando o acompanhante', () => {
    const result = planSeating({
      tables: tables(3),
      movable: [g('a', { seats: 2 }), g('b', { seats: 2 })],
      fixed: [],
      rules: [],
    });
    expect(result.unplaced).toHaveLength(1);
  });

  it('parte um grupo maior do que qualquer mesa', () => {
    const family = Array.from({ length: 6 }, (_, i) => g(`f${i}`, { familyGroup: 'Neto' }));
    const result = planSeating({ tables: tables(4, 4), movable: family, fixed: [], rules: [] });
    expect(result.unplaced).toEqual([]);
    const counts = ['t1', 't2'].map((t) => family.filter((f) => result.assignment.get(f.id) === t).length);
    expect(counts.sort()).toEqual([2, 4]);
  });

  it('reporta conflitos que já existiam entre convidados fixos', () => {
    const result = planSeating({
      tables: tables(4),
      movable: [],
      fixed: [g('a', { tableId: 't1' }), g('b', { tableId: 't1' })],
      rules: [{ a: 'a', b: 'b', kind: 'APART' }],
    });
    expect(result.conflicts).toEqual([['a', 'b']]);
  });

  it('ao reorganizar, troca pessoas para juntar quem deve ficar junto', () => {
    const result = planSeating({
      tables: tables(2, 2),
      movable: [g('a', { tableId: 't1' }), g('x', { tableId: 't1' }), g('b', { tableId: 't2' }), g('y', { tableId: 't2' })],
      fixed: [],
      rules: [
        { a: 'a', b: 'b', kind: 'TOGETHER' },
        { a: 'x', b: 'y', kind: 'TOGETHER' },
      ],
    });
    expect(result.togetherKept).toBe(2);
  });
});
