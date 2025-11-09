import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';

export interface CreateTableDto {
  weddingId: string;
  name: string;
  capacity?: number;
  shape?: 'round' | 'rectangular' | 'square';
}

export interface UpdateTableDto {
  name?: string;
  capacity?: number;
  shape?: string;
  positionX?: number;
  positionY?: number;
}

@Injectable()
export class SeatingService {
  constructor(private readonly prisma: PrismaService) {}

  async createTable(dto: CreateTableDto) {
    return this.prisma.table.create({
      data: {
        weddingId: dto.weddingId,
        name: dto.name,
        capacity: dto.capacity || 8,
        shape: dto.shape || 'round',
      },
    });
  }

  async findTablesByWedding(weddingId: string) {
    return this.prisma.table.findMany({
      where: { weddingId },
      include: {
        guests: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  async updateTable(id: string, dto: UpdateTableDto) {
    return this.prisma.table.update({
      where: { id },
      data: dto,
    });
  }

  async deleteTable(id: string) {
    // First, unassign all guests from this table
    await this.prisma.guest.updateMany({
      where: { tableId: id },
      data: { tableId: null },
    });
    
    return this.prisma.table.delete({ where: { id } });
  }

  async assignGuestToTable(guestId: string, tableId: string) {
    return this.prisma.guest.update({
      where: { id: guestId },
      data: { tableId },
    });
  }

  async unassignGuestFromTable(guestId: string) {
    return this.prisma.guest.update({
      where: { id: guestId },
      data: { tableId: null },
    });
  }

  async autoSuggestSeating(weddingId: string) {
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

