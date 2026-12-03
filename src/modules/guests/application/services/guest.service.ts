import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { EntitlementsService } from '@modules/billing/application/services/entitlements.service';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { CreateGuestDto, UpdateGuestDto, CsvGuestRowDto } from '../dtos/guest.dto';
import { assertSeatsAvailable } from '@modules/seating/application/seating-capacity';

@Injectable()
export class GuestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async create(user: CurrentUserData, dto: CreateGuestDto) {
    await this.access.assertWeddingAccess(user, dto.weddingId);
    await this.entitlements.assertCanAddGuests(dto.weddingId);
    if (dto.tableId) await this.assertTableInWedding(dto.tableId, dto.weddingId);

    const guest = await this.prisma.guest.create({
      data: {
        weddingId: dto.weddingId,
        firstName: dto.firstName.trim(),
        lastName: dto.lastName?.trim() ?? '',
        email: dto.email || null,
        phone: dto.phone || null,
        guestType: dto.guestType || 'ADULT',
        plusOne: dto.plusOne || false,
        plusOneName: dto.plusOneName,
        familyGroup: dto.familyGroup?.trim() || null,
        dietaryRestrictions: dto.dietaryRestrictions,
        allergies: dto.allergies,
        notes: dto.notes,
      },
    });

    // A mesa só é atribuída depois de confirmar que há lugar (o acompanhante também ocupa)
    if (dto.tableId) {
      try {
        await assertSeatsAvailable(this.prisma, dto.tableId, [guest.id]);
      } catch (error) {
        await this.prisma.guest.delete({ where: { id: guest.id } });
        throw error;
      }
      return this.prisma.guest.update({ where: { id: guest.id }, data: { tableId: dto.tableId } });
    }
    return guest;
  }

  async findByWedding(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);

    return this.prisma.guest.findMany({
      where: { weddingId },
      include: {
        table: true,
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });
  }

  async findById(user: CurrentUserData, id: string) {
    await this.access.assertGuestAccess(user, id);

    return this.prisma.guest.findUnique({
      where: { id },
      include: {
        table: true,
        invitations: true,
      },
    });
  }

  async update(user: CurrentUserData, id: string, dto: UpdateGuestDto) {
    const guest = await this.access.assertGuestAccess(user, id);
    const data = { ...dto, familyGroup: dto.familyGroup === undefined ? undefined : dto.familyGroup.trim() || null };

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.guest.update({ where: { id }, data: { ...data, tableId: undefined } });

      // Mesa nova (ou acompanhante acrescentado na mesma mesa): tem de haver lugar
      const targetTable = dto.tableId === undefined ? updated.tableId : dto.tableId;
      if (targetTable) {
        await this.assertTableInWedding(targetTable, guest.weddingId, tx);
        if (dto.tableId !== undefined && dto.tableId !== updated.tableId) {
          await assertSeatsAvailable(tx, targetTable, [id]);
        } else if (dto.plusOne === true) {
          const others = await tx.guest.findMany({ where: { tableId: targetTable }, select: { plusOne: true } });
          const table = await tx.table.findUnique({ where: { id: targetTable }, select: { capacity: true, name: true } });
          const occupied = others.reduce((sum, g) => sum + (g.plusOne ? 2 : 1), 0);
          if (table && occupied > table.capacity) {
            throw new BadRequestException(`Não há lugar para o acompanhante na ${table.name}. Mude o convidado de mesa primeiro.`);
          }
        }
      }

      if (dto.tableId === undefined) return updated;
      return tx.guest.update({ where: { id }, data: { tableId: dto.tableId } });
    });
  }

  private async assertTableInWedding(tableId: string, weddingId: string, db: any = this.prisma) {
    const table = await db.table.findUnique({ where: { id: tableId }, select: { weddingId: true } });
    if (!table || table.weddingId !== weddingId) {
      throw new BadRequestException('Mesa inválida para este evento');
    }
  }

  async delete(user: CurrentUserData, id: string) {
    await this.access.assertGuestAccess(user, id);
    return this.prisma.guest.delete({ where: { id } });
  }

  /** Apaga vários convidados de uma vez (só os deste evento). */
  async deleteMany(user: CurrentUserData, weddingId: string, guestIds: string[]) {
    await this.access.assertWeddingAccess(user, weddingId);
    const result = await this.prisma.guest.deleteMany({ where: { id: { in: guestIds }, weddingId } });
    return { deleted: result.count };
  }

  async importFromCSV(user: CurrentUserData, weddingId: string, csvData: CsvGuestRowDto[]) {
    await this.access.assertWeddingAccess(user, weddingId);

    const guests = csvData
      .map((row) => ({
        weddingId,
        firstName: (row.firstName || row.nome || '').trim(),
        lastName: (row.lastName || row.sobrenome || '').trim(),
        email: row.email,
        phone: row.phone || row.telefone,
        familyGroup: row.familyGroup || row.familia,
        guestType: row.guestType || 'ADULT',
      }))
      .filter((guest) => guest.firstName);

    await this.entitlements.assertCanAddGuests(weddingId, guests.length);

    const result = await this.prisma.guest.createMany({
      data: guests,
      skipDuplicates: true,
    });

    return { count: result.count, skipped: csvData.length - result.count };
  }

  async getStatistics(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);

    const [total, accepted, declined, pending] = await Promise.all([
      this.prisma.guest.count({ where: { weddingId } }),
      this.prisma.guest.count({ where: { weddingId, rsvpStatus: 'ACCEPTED' } }),
      this.prisma.guest.count({ where: { weddingId, rsvpStatus: 'DECLINED' } }),
      this.prisma.guest.count({ where: { weddingId, rsvpStatus: 'PENDING' } }),
    ]);

    return { total, accepted, declined, pending };
  }
}
