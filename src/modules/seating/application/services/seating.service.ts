import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { CreateSeatingRuleDto, CreateTableDto, CreateTablesBulkDto, OptimizeSeatingDto, UpdateTableDto } from '../dtos/seating.dto';
import { assertSeatsAvailable, seatsFor } from '../seating-capacity';
import { PlannerGuest, PlannerRule, orderedPair, planSeating } from '../seating-planner';
import { matchWish } from '../seating-wishes';

type GuestRow = {
  id: string;
  firstName: string;
  lastName: string;
  plusOne: boolean;
  familyGroup: string | null;
  tableId: string | null;
  rsvpStatus: string;
};

const GUEST_ROW_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  plusOne: true,
  familyGroup: true,
  tableId: true,
  rsvpStatus: true,
} as const;

const fullName = (g: { firstName: string; lastName: string }) =>
  g.lastName && g.lastName.trim() !== g.firstName.trim() ? `${g.firstName} ${g.lastName}`.trim() : g.firstName.trim();

@Injectable()
export class SeatingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async createTable(user: CurrentUserData, dto: CreateTableDto) {
    await this.access.assertWeddingAccess(user, dto.weddingId);

    return this.prisma.table.create({
      data: {
        weddingId: dto.weddingId,
        name: dto.name,
        capacity: dto.capacity || 8,
        shape: dto.shape || 'round',
      },
    });
  }

  /** Cria várias mesas numeradas a seguir às que já existem, sem repetir nomes. */
  async createTablesBulk(user: CurrentUserData, dto: CreateTablesBulkDto) {
    await this.access.assertWeddingAccess(user, dto.weddingId);

    const existing = await this.prisma.table.findMany({ where: { weddingId: dto.weddingId }, select: { name: true } });
    const taken = new Set(existing.map((table) => table.name.trim().toLowerCase()));
    const prefix = dto.prefix?.trim() || 'Mesa';

    const names: string[] = [];
    for (let n = 1; names.length < dto.count; n++) {
      const name = `${prefix} ${n}`;
      if (!taken.has(name.toLowerCase())) names.push(name);
    }

    await this.prisma.table.createMany({
      data: names.map((name) => ({
        weddingId: dto.weddingId,
        name,
        capacity: dto.capacity,
        shape: dto.shape || 'round',
      })),
    });

    return { created: names.length };
  }

  async findTablesByWedding(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);

    return this.prisma.table.findMany({
      where: { weddingId },
      include: {
        guests: true,
      },
      // Pela ordem em que foram criadas: "Mesa 2" antes de "Mesa 10"
      orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
    });
  }

  async updateTable(user: CurrentUserData, id: string, dto: UpdateTableDto) {
    await this.access.assertTableAccess(user, id);

    if (dto.capacity !== undefined) {
      const guests = await this.prisma.guest.findMany({ where: { tableId: id }, select: { plusOne: true } });
      const occupied = guests.reduce((sum, guest) => sum + seatsFor(guest), 0);
      if (dto.capacity < occupied) {
        throw new BadRequestException(
          `Esta mesa já tem ${occupied} lugares ocupados. Tire alguém da mesa antes de reduzir a capacidade.`,
        );
      }
    }

    return this.prisma.table.update({
      where: { id },
      data: dto,
    });
  }

  async deleteTable(user: CurrentUserData, id: string) {
    await this.access.assertTableAccess(user, id);

    // Os convidados desta mesa voltam a ficar sem mesa
    await this.prisma.guest.updateMany({
      where: { tableId: id },
      data: { tableId: null },
    });

    return this.prisma.table.delete({ where: { id } });
  }

  async assignGuestToTable(user: CurrentUserData, guestId: string, tableId: string) {
    return this.assignGuests(user, tableId, [guestId]).then(() =>
      this.prisma.guest.findUnique({ where: { id: guestId } }),
    );
  }

  /** Senta vários convidados na mesma mesa, de uma vez, sem ultrapassar os lugares. */
  async assignGuests(user: CurrentUserData, tableId: string, guestIds: string[]) {
    const table = await this.access.assertTableAccess(user, tableId);
    const ids = [...new Set(guestIds)];

    const valid = await this.prisma.guest.count({ where: { id: { in: ids }, weddingId: table.weddingId } });
    if (valid !== ids.length) {
      throw new BadRequestException('Um ou mais convidados não pertencem a este evento');
    }

    const assigned = await this.prisma.$transaction(async (tx) => {
      await assertSeatsAvailable(tx, tableId, ids);
      const result = await tx.guest.updateMany({ where: { id: { in: ids } }, data: { tableId } });
      return result.count;
    });

    // Não se impede: o casal pode ter razões. Mas fica a saber que juntou dois incompatíveis.
    const conflicts = await this.conflictsAtTable(tableId, ids);
    return { assigned, conflicts };
  }

  /** Pares incompatíveis (APART) que ficaram juntos nesta mesa por causa dos convidados indicados. */
  private async conflictsAtTable(tableId: string, newcomers: string[]) {
    const atTable = await this.prisma.guest.findMany({ where: { tableId }, select: { id: true, firstName: true, lastName: true } });
    const ids = atTable.map((g) => g.id);
    const rules = await this.prisma.seatingRule.findMany({
      where: { kind: 'APART', guestAId: { in: ids }, guestBId: { in: ids } },
      select: { guestAId: true, guestBId: true },
    });
    const byId = new Map(atTable.map((g) => [g.id, g]));
    return rules
      .filter((r) => newcomers.includes(r.guestAId) || newcomers.includes(r.guestBId))
      .map((r) => ({ guestA: fullName(byId.get(r.guestAId)!), guestB: fullName(byId.get(r.guestBId)!) }));
  }

  async unassignGuestFromTable(user: CurrentUserData, guestId: string) {
    await this.access.assertGuestAccess(user, guestId);

    return this.prisma.guest.update({
      where: { id: guestId },
      data: { tableId: null },
    });
  }

  /**
   * Distribui automaticamente quem ainda não tem mesa pelos lugares livres. Mantém juntos os
   * grupos (familyGroup) e as regras "juntos", e nunca senta dois incompatíveis na mesma mesa.
   */
  async autoAssign(user: CurrentUserData, weddingId: string, onlyConfirmed = true) {
    const result = await this.optimize(user, { weddingId, mode: 'fill', onlyConfirmed, apply: true });
    return { assigned: result.assigned, unplaced: result.unplaced.length };
  }

  // ---------- Mesas sem conflitos: regras, conflitos e otimização ----------

  async listRules(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);
    const rules = await this.prisma.seatingRule.findMany({
      where: { weddingId },
      include: {
        guestA: { select: { id: true, firstName: true, lastName: true, tableId: true } },
        guestB: { select: { id: true, firstName: true, lastName: true, tableId: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rules.map((rule) => ({
      id: rule.id,
      kind: rule.kind,
      note: rule.note,
      guestA: { id: rule.guestA.id, name: fullName(rule.guestA), tableId: rule.guestA.tableId },
      guestB: { id: rule.guestB.id, name: fullName(rule.guestB), tableId: rule.guestB.tableId },
      createdAt: rule.createdAt,
    }));
  }

  /** Cria a regra ou, se o par já tiver uma, substitui-a (um par não pode ser "juntos" e "separados"). */
  async upsertRule(user: CurrentUserData, dto: CreateSeatingRuleDto) {
    await this.access.assertWeddingAccess(user, dto.weddingId);
    if (dto.guestAId === dto.guestBId) throw new BadRequestException('Escolha duas pessoas diferentes.');

    const found = await this.prisma.guest.count({ where: { id: { in: [dto.guestAId, dto.guestBId] }, weddingId: dto.weddingId } });
    if (found !== 2) throw new BadRequestException('Um ou mais convidados não pertencem a este evento');

    const [guestAId, guestBId] = orderedPair(dto.guestAId, dto.guestBId);
    const note = dto.note?.trim() || null;
    return this.prisma.seatingRule.upsert({
      where: { weddingId_guestAId_guestBId: { weddingId: dto.weddingId, guestAId, guestBId } },
      create: { weddingId: dto.weddingId, guestAId, guestBId, kind: dto.kind, note },
      update: { kind: dto.kind, note },
    });
  }

  async deleteRule(user: CurrentUserData, id: string) {
    const rule = await this.prisma.seatingRule.findUnique({ where: { id }, select: { weddingId: true } });
    if (!rule) throw new NotFoundException('Regra não encontrada');
    await this.access.assertWeddingAccess(user, rule.weddingId);
    await this.prisma.seatingRule.delete({ where: { id } });
    return { deleted: true };
  }

  /**
   * Estado atual: incompatíveis sentados juntos, "juntos" em mesas diferentes, e os pedidos feitos
   * no RSVP com as pessoas da lista que parecem ter sido mencionadas (só sugestões ainda sem regra).
   */
  async conflicts(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);
    const [guests, rules, tables] = await Promise.all([
      this.prisma.guest.findMany({ where: { weddingId }, select: { ...GUEST_ROW_SELECT, seatingWish: true } }),
      this.prisma.seatingRule.findMany({ where: { weddingId }, select: { id: true, guestAId: true, guestBId: true, kind: true } }),
      this.prisma.table.findMany({ where: { weddingId }, select: { id: true, name: true } }),
    ]);
    const byId = new Map(guests.map((g) => [g.id, g]));
    const tableName = new Map(tables.map((t) => [t.id, t.name]));
    const ruled = new Set(rules.map((r) => `${r.guestAId}|${r.guestBId}`));

    type Pair = { ruleId: string; guestA: { id: string; name: string }; guestB: { id: string; name: string } };
    const apartTogether: Array<Pair & { tableId: string; tableName: string }> = [];
    const togetherApart: Array<Pair & { tableA: string; tableB: string }> = [];
    for (const rule of rules) {
      const a = byId.get(rule.guestAId);
      const b = byId.get(rule.guestBId);
      if (!a || !b) continue;
      const pair = { ruleId: rule.id, guestA: { id: a.id, name: fullName(a) }, guestB: { id: b.id, name: fullName(b) } };
      if (rule.kind === 'APART' && a.tableId && a.tableId === b.tableId) {
        apartTogether.push({ ...pair, tableId: a.tableId, tableName: tableName.get(a.tableId) ?? '' });
      }
      if (rule.kind === 'TOGETHER' && a.tableId && b.tableId && a.tableId !== b.tableId) {
        togetherApart.push({ ...pair, tableA: tableName.get(a.tableId) ?? '', tableB: tableName.get(b.tableId) ?? '' });
      }
    }

    const candidates = guests.filter((g) => g.rsvpStatus !== 'DECLINED');
    const wishes = guests
      .filter((g) => g.seatingWish?.trim())
      .map((g) => {
        const suggestions = matchWish(g.seatingWish!, candidates, g.id)
          .filter((other) => !ruled.has(orderedPair(g.id, other).join('|')))
          .map((other) => ({ id: other, name: fullName(byId.get(other)!) }));
        return { guest: { id: g.id, name: fullName(g) }, wish: g.seatingWish!, suggestions };
      });

    return { apartTogether, togetherApart, wishes };
  }

  /**
   * Proposta de distribuição que respeita lugares e regras. Com apply=false nada muda (pré-visualização);
   * com apply=true a proposta é gravada.
   */
  async optimize(user: CurrentUserData, dto: OptimizeSeatingDto) {
    const { weddingId, mode } = dto;
    const onlyConfirmed = dto.onlyConfirmed ?? true;
    await this.access.assertWeddingAccess(user, weddingId);

    const [tables, guests, rules] = await Promise.all([
      this.prisma.table.findMany({
        where: { weddingId },
        select: { id: true, name: true, capacity: true },
        orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.guest.findMany({ where: { weddingId }, select: GUEST_ROW_SELECT, orderBy: { createdAt: 'asc' } }) as Promise<GuestRow[]>,
      this.prisma.seatingRule.findMany({ where: { weddingId }, select: { guestAId: true, guestBId: true, kind: true } }),
    ]);

    const eligible = (g: GuestRow) => (onlyConfirmed ? g.rsvpStatus === 'ACCEPTED' : g.rsvpStatus !== 'DECLINED');
    const tableIds = new Set(tables.map((t) => t.id));
    const toPlanner = (g: GuestRow): PlannerGuest => ({
      id: g.id,
      seats: seatsFor(g),
      familyGroup: g.familyGroup,
      tableId: g.tableId && tableIds.has(g.tableId) ? g.tableId : null,
    });

    const movableRows = guests.filter((g) => eligible(g) && (mode === 'reorganize' || !g.tableId));
    const movableIds = new Set(movableRows.map((g) => g.id));
    const fixedRows = guests.filter((g) => !movableIds.has(g.id) && g.tableId);

    const plannerRules: PlannerRule[] = rules.map((r) => ({ a: r.guestAId, b: r.guestBId, kind: r.kind }));
    const plan = planSeating({
      tables: tables.map((t) => ({ id: t.id, capacity: t.capacity })),
      movable: movableRows.map(toPlanner),
      fixed: fixedRows.map(toPlanner),
      rules: plannerRules,
    });

    const byId = new Map(guests.map((g) => [g.id, g]));
    const name = (id: string) => fullName(byId.get(id)!);
    const tableName = new Map(tables.map((t) => [t.id, t.name]));

    const changes = movableRows.filter((g) => (plan.assignment.get(g.id) ?? null) !== (g.tableId ?? null));
    const assigned = movableRows.filter((g) => !g.tableId && plan.assignment.get(g.id)).length;
    const moved = movableRows.filter((g) => g.tableId && plan.assignment.get(g.id) && plan.assignment.get(g.id) !== g.tableId).length;

    if (dto.apply && changes.length > 0) {
      const perTable = new Map<string, string[]>();
      for (const g of changes) {
        const target = plan.assignment.get(g.id);
        if (target) perTable.set(target, [...(perTable.get(target) ?? []), g.id]);
      }
      const ops: Prisma.PrismaPromise<Prisma.BatchPayload>[] = [];
      if (mode === 'reorganize') {
        ops.push(this.prisma.guest.updateMany({ where: { id: { in: changes.map((g) => g.id) } }, data: { tableId: null } }));
      }
      for (const [tableId, ids] of perTable) {
        // No modo "fill" só se senta quem continua sem mesa (outro pedido pode ter sentado entretanto)
        const where = mode === 'fill' ? { id: { in: ids }, tableId: null } : { id: { in: ids } };
        ops.push(this.prisma.guest.updateMany({ where, data: { tableId } }));
      }
      await this.prisma.$transaction(ops);
    }

    // Proposta mesa a mesa, com quem fica sentado no fim
    const finalTable = (g: GuestRow) => (movableIds.has(g.id) ? plan.assignment.get(g.id) ?? null : g.tableId);
    const proposal = tables.map((t) => {
      const seated = guests.filter((g) => finalTable(g) === t.id);
      return {
        id: t.id,
        name: t.name,
        capacity: t.capacity,
        seats: seated.reduce((sum, g) => sum + seatsFor(g), 0),
        guests: seated.map((g) => ({ id: g.id, name: fullName(g), plusOne: g.plusOne, changed: changes.some((c) => c.id === g.id) })),
      };
    });

    return {
      applied: Boolean(dto.apply),
      assigned,
      moved,
      unplaced: plan.unplaced.map((id) => ({ id, name: name(id) })),
      together: { kept: plan.togetherKept, total: plan.togetherTotal },
      conflicts: plan.conflicts.map(([a, b]) => ({
        guestA: name(a),
        guestB: name(b),
        tableName: tableName.get(finalTable(byId.get(a)!) ?? '') ?? '',
      })),
      separated: plan.separated.map(([a, b]) => ({ guestA: name(a), guestB: name(b) })),
      tables: proposal,
    };
  }

  async autoSuggestSeating(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);

    // Sugestão simples: agrupa por familyGroup
    const guests = await this.prisma.guest.findMany({
      where: { weddingId, rsvpStatus: 'ACCEPTED' },
    });

    const families = new Map<string, any[]>();
    guests.forEach((guest) => {
      const family = guest.familyGroup || 'Sem Grupo';
      if (!families.has(family)) {
        families.set(family, []);
      }
      families.get(family)!.push(guest);
    });

    return Array.from(families.entries()).map(([family, members]) => ({
      tableName: `Mesa ${family}`,
      guests: members,
      count: members.length,
    }));
  }
}
