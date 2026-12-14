import { BadRequestException } from '@nestjs/common';
import { SeatingService } from './seating.service';

/** Prisma em memória, só com o que o serviço de mesas usa. */
function fakePrisma(tables: any[], guests: any[], rules: any[] = []) {
  const matches = (g: any, where: any = {}) =>
    (!where.id?.in || where.id.in.includes(g.id)) &&
    (where.weddingId === undefined || g.weddingId === where.weddingId) &&
    (where.tableId === undefined || g.tableId === where.tableId) &&
    (!where.NOT || g.tableId !== where.NOT.tableId) &&
    (where.rsvpStatus === undefined ||
      (typeof where.rsvpStatus === 'string' ? g.rsvpStatus === where.rsvpStatus : g.rsvpStatus !== where.rsvpStatus.not));

  const prisma: any = {
    table: {
      findUnique: async ({ where }: any) => {
        const t = tables.find((x) => x.id === where.id);
        return t && { ...t, guests: guests.filter((g) => g.tableId === t.id) };
      },
      findMany: async () => tables.map((t) => ({ ...t, guests: guests.filter((g) => g.tableId === t.id) })),
    },
    guest: {
      count: async ({ where }: any) => guests.filter((g) => matches(g, where)).length,
      findMany: async ({ where }: any) => guests.filter((g) => matches(g, where)),
      updateMany: async ({ where, data }: any) => {
        const hit = guests.filter((g) => matches(g, where));
        hit.forEach((g) => Object.assign(g, data));
        return { count: hit.length };
      },
    },
    seatingRule: {
      findMany: async ({ where }: any = {}) =>
        rules.filter(
          (r) =>
            (!where?.kind || r.kind === where.kind) &&
            (!where?.guestAId?.in || where.guestAId.in.includes(r.guestAId)) &&
            (!where?.guestBId?.in || where.guestBId.in.includes(r.guestBId)),
        ),
    },
    $transaction: async (arg: any) => (typeof arg === 'function' ? arg(prisma) : Promise.all(arg)),
  };
  return prisma;
}

const access: any = {
  assertWeddingAccess: async () => ({ id: 'w1' }),
  assertTableAccess: async (_: any, id: string) => ({ id, weddingId: 'w1' }),
};
const user: any = { userId: 'u1', role: 'COUPLE_ADMIN' };
const guest = (id: string, extra: any = {}) => ({
  id,
  firstName: id,
  lastName: '',
  weddingId: 'w1',
  tableId: null,
  plusOne: false,
  familyGroup: null,
  rsvpStatus: 'ACCEPTED',
  ...extra,
});

describe('SeatingService', () => {
  it('senta vários convidados quando há lugar', async () => {
    const guests = [guest('a'), guest('b')];
    const service = new SeatingService(fakePrisma([{ id: 't1', name: 'Mesa 1', capacity: 4 }], guests), access);

    await service.assignGuests(user, 't1', ['a', 'b']);

    expect(guests.map((g) => g.tableId)).toEqual(['t1', 't1']);
  });

  it('recusa quando o acompanhante já não cabe', async () => {
    const guests = [guest('a', { tableId: 't1' }), guest('b', { plusOne: true })];
    const service = new SeatingService(fakePrisma([{ id: 't1', name: 'Mesa 1', capacity: 2 }], guests), access);

    await expect(service.assignGuests(user, 't1', ['b'])).rejects.toThrow(BadRequestException);
    expect(guests[1].tableId).toBeNull();
  });

  it('quem já está na mesa não conta duas vezes', async () => {
    const guests = [guest('a', { tableId: 't1' }), guest('b')];
    const service = new SeatingService(fakePrisma([{ id: 't1', name: 'Mesa 1', capacity: 2 }], guests), access);

    await service.assignGuests(user, 't1', ['a', 'b']);
    expect(guests[1].tableId).toBe('t1');
  });

  it('distribui mantendo o grupo junto e só com confirmados', async () => {
    const guests = [
      guest('f1', { familyGroup: 'Família Silva' }),
      guest('f2', { familyGroup: 'família silva' }),
      guest('f3', { familyGroup: 'Família Silva', plusOne: true }),
      guest('s1'),
      guest('p1', { rsvpStatus: 'PENDING' }),
    ];
    const tables = [
      { id: 't1', name: 'Mesa 1', capacity: 3 },
      { id: 't2', name: 'Mesa 2', capacity: 5 },
    ];
    const service = new SeatingService(fakePrisma(tables, guests), access);

    const result = await service.autoAssign(user, 'w1', true);

    // A família (4 lugares) só cabe inteira na Mesa 2
    expect(['f1', 'f2', 'f3'].map((id) => guests.find((g) => g.id === id)!.tableId)).toEqual(['t2', 't2', 't2']);
    expect(guests.find((g) => g.id === 's1')!.tableId).not.toBeNull();
    expect(guests.find((g) => g.id === 'p1')!.tableId).toBeNull();
    expect(result).toEqual({ assigned: 4, unplaced: 0 });
  });

  it('conta quem fica sem lugar', async () => {
    const guests = [guest('a'), guest('b'), guest('c')];
    const service = new SeatingService(fakePrisma([{ id: 't1', name: 'Mesa 1', capacity: 2 }], guests), access);

    const result = await service.autoAssign(user, 'w1', true);
    expect(result).toEqual({ assigned: 2, unplaced: 1 });
  });

  it('avisa quando senta dois incompatíveis na mesma mesa', async () => {
    const guests = [guest('a', { tableId: 't1' }), guest('b')];
    const rules = [{ guestAId: 'a', guestBId: 'b', kind: 'APART' }];
    const service = new SeatingService(fakePrisma([{ id: 't1', name: 'Mesa 1', capacity: 4 }], guests, rules), access);

    const result = await service.assignGuests(user, 't1', ['b']);
    expect(result).toEqual({ assigned: 1, conflicts: [{ guestA: 'a', guestB: 'b' }] });
  });

  it('a distribuição automática não junta incompatíveis', async () => {
    const guests = [guest('a', { tableId: 't1' }), guest('b'), guest('c')];
    const rules = [{ guestAId: 'a', guestBId: 'b', kind: 'APART' }];
    const tables = [
      { id: 't1', name: 'Mesa 1', capacity: 4 },
      { id: 't2', name: 'Mesa 2', capacity: 4 },
    ];
    const service = new SeatingService(fakePrisma(tables, guests, rules), access);

    await service.autoAssign(user, 'w1', true);
    expect(guests.find((g) => g.id === 'b')!.tableId).toBe('t2');
  });
});
