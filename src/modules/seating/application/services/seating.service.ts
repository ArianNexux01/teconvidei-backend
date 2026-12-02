import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { CreateTableDto, UpdateTableDto } from '../dtos/seating.dto';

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

  async findTablesByWedding(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);

    return this.prisma.table.findMany({
      where: { weddingId },
      include: {
        guests: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  async updateTable(user: CurrentUserData, id: string, dto: UpdateTableDto) {
    await this.access.assertTableAccess(user, id);

    return this.prisma.table.update({
      where: { id },
      data: dto,
    });
  }

  async deleteTable(user: CurrentUserData, id: string) {
    await this.access.assertTableAccess(user, id);

    // First, unassign all guests from this table
    await this.prisma.guest.updateMany({
      where: { tableId: id },
      data: { tableId: null },
    });

    return this.prisma.table.delete({ where: { id } });
  }

  async assignGuestToTable(user: CurrentUserData, guestId: string, tableId: string) {
    const [guest, table] = await Promise.all([
      this.access.assertGuestAccess(user, guestId),
      this.access.assertTableAccess(user, tableId),
    ]);

    if (guest.weddingId !== table.weddingId) {
      throw new BadRequestException('Convidado e mesa pertencem a casamentos diferentes');
    }

    return this.prisma.guest.update({
      where: { id: guestId },
      data: { tableId },
    });
  }

  async unassignGuestFromTable(user: CurrentUserData, guestId: string) {
    await this.access.assertGuestAccess(user, guestId);

    return this.prisma.guest.update({
      where: { id: guestId },
      data: { tableId: null },
    });
  }

  async autoSuggestSeating(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);

    // Simple auto-suggestion: group by familyGroup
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

    const suggestions = Array.from(families.entries()).map(([family, members]) => ({
      tableName: `Mesa ${family}`,
      guests: members,
      count: members.length,
    }));

    return suggestions;
  }
}
