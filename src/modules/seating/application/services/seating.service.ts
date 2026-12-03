import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { CreateTableDto, CreateTablesBulkDto, UpdateTableDto } from '../dtos/seating.dto';
import { assertSeatsAvailable, seatsFor } from '../seating-capacity';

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

    return this.prisma.$transaction(async (tx) => {
      await assertSeatsAvailable(tx, tableId, ids);
      const result = await tx.guest.updateMany({ where: { id: { in: ids } }, data: { tableId } });
      return { assigned: result.count };
    });
  }

  async unassignGuestFromTable(user: CurrentUserData, guestId: string) {
    await this.access.assertGuestAccess(user, guestId);

    return this.prisma.guest.update({
      where: { id: guestId },
      data: { tableId: null },
    });
  }

  /**
   * Distribui automaticamente quem ainda não tem mesa pelos lugares livres.
   * Mantém cada grupo (familyGroup) junto sempre que cabe numa mesa; os grupos maiores
   * vão primeiro, para a mesa onde sobram menos lugares (melhor encaixe).
   */
  async autoAssign(user: CurrentUserData, weddingId: string, onlyConfirmed = true) {
    await this.access.assertWeddingAccess(user, weddingId);

    const [tables, guests] = await Promise.all([
      this.prisma.table.findMany({
        where: { weddingId },
        select: { id: true, capacity: true, guests: { select: { plusOne: true } } },
        orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.guest.findMany({
        where: {
          weddingId,
          tableId: null,
          rsvpStatus: onlyConfirmed ? 'ACCEPTED' : { not: 'DECLINED' },
        },
        select: { id: true, plusOne: true, familyGroup: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const free = new Map(
      tables.map((table) => [table.id, table.capacity - table.guests.reduce((sum, g) => sum + seatsFor(g), 0)]),
    );

    // Grupos: quem partilha familyGroup fica junto; quem não tem grupo vai sozinho
    const groups = new Map<string, typeof guests>();
    for (const guest of guests) {
      const key = guest.familyGroup?.trim().toLowerCase() || `__${guest.id}`;
      groups.set(key, [...(groups.get(key) ?? []), guest]);
    }
    const ordered = [...groups.values()].sort(
      (a, b) => b.reduce((s, g) => s + seatsFor(g), 0) - a.reduce((s, g) => s + seatsFor(g), 0),
    );

    const plan = new Map<string, string[]>(); // tableId -> guestIds
    const place = (tableId: string, members: typeof guests) => {
      plan.set(tableId, [...(plan.get(tableId) ?? []), ...members.map((m) => m.id)]);
      free.set(tableId, free.get(tableId)! - members.reduce((s, g) => s + seatsFor(g), 0));
    };
    const bestFit = (needed: number) =>
      [...free.entries()]
        .filter(([, seats]) => seats >= needed)
        .sort((a, b) => a[1] - b[1])[0]?.[0];

    let unplaced = 0;
    for (const group of ordered) {
      const needed = group.reduce((s, g) => s + seatsFor(g), 0);
      const whole = bestFit(needed);
      if (whole) {
        place(whole, group);
        continue;
      }
      // O grupo não cabe inteiro em nenhuma mesa: senta um a um onde houver mais espaço
      for (const member of group) {
        const roomiest = [...free.entries()]
          .filter(([, seats]) => seats >= seatsFor(member))
          .sort((a, b) => b[1] - a[1])[0]?.[0];
        if (roomiest) place(roomiest, [member]);
        else unplaced++;
      }
    }

    await this.prisma.$transaction(
      [...plan.entries()].map(([tableId, ids]) =>
        this.prisma.guest.updateMany({ where: { id: { in: ids }, tableId: null }, data: { tableId } }),
      ),
    );

    const assigned = [...plan.values()].reduce((sum, ids) => sum + ids.length, 0);
    return { assigned, unplaced };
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
