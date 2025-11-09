import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';

export interface CreateGuestDto {
  weddingId: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  guestType?: 'ADULT' | 'CHILD' | 'INFANT';
  plusOne?: boolean;
  familyGroup?: string;
  dietaryRestrictions?: string;
  allergies?: string;
}

export interface UpdateGuestDto {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  rsvpStatus?: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'MAYBE';
  plusOne?: boolean;
  plusOneName?: string;
  attendingCeremony?: boolean;
  attendingReception?: boolean;
  dietaryRestrictions?: string;
  allergies?: string;
  tableId?: string;
}

@Injectable()
export class GuestService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateGuestDto) {
    return this.prisma.guest.create({
      data: {
        weddingId: dto.weddingId,
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email,
        phone: dto.phone,
        guestType: dto.guestType || 'ADULT',
        plusOne: dto.plusOne || false,
        familyGroup: dto.familyGroup,
        dietaryRestrictions: dto.dietaryRestrictions,
        allergies: dto.allergies,
      },
    });
  }

  async findByWedding(weddingId: string) {
    return this.prisma.guest.findMany({
      where: { weddingId },
      include: {
        table: true,
      },
      orderBy: { lastName: 'asc' },
    });
  }

  async findById(id: string) {
    return this.prisma.guest.findUnique({
      where: { id },
      include: {
        table: true,
        invitations: true,
      },
    });
  }

  async update(id: string, dto: UpdateGuestDto) {
    return this.prisma.guest.update({
      where: { id },
      data: dto,
    });
  }

  async delete(id: string) {
    return this.prisma.guest.delete({ where: { id } });
  }

  async importFromCSV(weddingId: string, csvData: any[]) {
    const guests = csvData.map((row) => ({
      weddingId,
      firstName: row.firstName || row.nome,
      lastName: row.lastName || row.sobrenome,
      email: row.email,
      phone: row.phone || row.telefone,
      familyGroup: row.familyGroup || row.familia,
      guestType: row.guestType || 'ADULT',
    }));

    return this.prisma.guest.createMany({
      data: guests,
      skipDuplicates: true,
    });
  }

  async getStatistics(weddingId: string) {
    const [total, accepted, declined, pending] = await Promise.all([
      this.prisma.guest.count({ where: { weddingId } }),
      this.prisma.guest.count({ where: { weddingId, rsvpStatus: 'ACCEPTED' } }),
      this.prisma.guest.count({ where: { weddingId, rsvpStatus: 'DECLINED' } }),
      this.prisma.guest.count({ where: { weddingId, rsvpStatus: 'PENDING' } }),
    ]);

    return { total, accepted, declined, pending };
  }
}

