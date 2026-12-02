import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { EntitlementsService } from '@modules/billing/application/services/entitlements.service';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { CreateGuestDto, UpdateGuestDto, CsvGuestRowDto } from '../dtos/guest.dto';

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

  async findByWedding(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);

    return this.prisma.guest.findMany({
      where: { weddingId },
      include: {
        table: true,
      },
      orderBy: { lastName: 'asc' },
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

    // A mesa tem de pertencer ao mesmo casamento do convidado
    if (dto.tableId) {
      const table = await this.prisma.table.findUnique({
        where: { id: dto.tableId },
        select: { weddingId: true },
      });
      if (!table || table.weddingId !== guest.weddingId) {
        throw new BadRequestException('Mesa inválida para este casamento');
      }
    }

    return this.prisma.guest.update({
      where: { id },
      data: dto,
    });
  }

  async delete(user: CurrentUserData, id: string) {
    await this.access.assertGuestAccess(user, id);
    return this.prisma.guest.delete({ where: { id } });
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
      .filter((guest) => guest.firstName && guest.lastName);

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
