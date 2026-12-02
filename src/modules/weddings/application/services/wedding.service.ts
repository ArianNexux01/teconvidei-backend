import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { WeddingStatus } from '../../domain/entities/wedding.entity';
import { CreateWeddingDto, UpdateWeddingDto } from '../dtos/wedding.dto';

/** Palavras que não podem ser endereços de eventos (rotas e nomes de sistema). */
const RESERVED_SLUGS = new Set(['admin', 'api', 'auth', 'dashboard', 'media', 'public', 'rsvp', 'e', 'static', 'www']);

@Injectable()
export class WeddingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async create(userId: string, dto: CreateWeddingDto) {
    const slug = this.generateSlug(dto.coupleName1, dto.coupleName2);

    return this.prisma.wedding.create({
      data: {
        ...this.withoutUndefined(dto),
        slug,
        status: WeddingStatus.PLANNING,
        publicPageEnabled: false,
        templateTheme: 'romantic',
        ownerId: userId,
      } as any,
    });
  }

  async findByUser(userId: string) {
    return this.prisma.wedding.findFirst({
      where: {
        ownerId: userId,
      },
      include: {
        guests: { take: 10 },
        budgetItems: { take: 5 },
      },
    });
  }

  async findById(user: CurrentUserData, id: string) {
    await this.access.assertWeddingAccess(user, id);

    return this.prisma.wedding.findUnique({
      where: { id },
      include: {
        guests: true,
        tables: true,
        budgetItems: true,
        gifts: true,
        tasks: true,
      },
    });
  }

  async findBySlug(slug: string) {
    return this.prisma.wedding.findUnique({
      where: { slug },
      select: {
        id: true,
        coupleName1: true,
        coupleName2: true,
        weddingDate: true,
        ceremonyTime: true,
        receptionTime: true,
        ceremonyVenue: true,
        ceremonyAddress: true,
        receptionVenue: true,
        receptionAddress: true,
        dressCode: true,
        customMessage: true,
        templateTheme: true,
        publicPageEnabled: true,
      },
    });
  }

  async update(user: CurrentUserData, id: string, dto: UpdateWeddingDto) {
    await this.access.assertWeddingAccess(user, id);

    return this.prisma.wedding.update({
      where: { id },
      data: this.withoutUndefined(dto),
    });
  }

  /** O endereço é único em toda a plataforma. Nomes reservados ficam de fora para não colidirem com rotas. */
  async updateSlug(user: CurrentUserData, id: string, slug: string) {
    await this.access.assertWeddingAccess(user, id);
    if (RESERVED_SLUGS.has(slug)) throw new ConflictException('Este endereço não está disponível.');

    try {
      return await this.prisma.wedding.update({ where: { id }, data: { slug }, select: { id: true, slug: true } });
    } catch (error: any) {
      if (error?.code === 'P2002') throw new ConflictException('Este endereço já está a ser usado. Escolha outro.');
      throw error;
    }
  }

  async togglePublicPage(user: CurrentUserData, id: string, enabled: boolean) {
    await this.access.assertWeddingAccess(user, id);

    return this.prisma.wedding.update({
      where: { id },
      data: { publicPageEnabled: enabled },
    });
  }

  private withoutUndefined<T extends object>(dto: T): Partial<T> {
    return Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined),
    ) as Partial<T>;
  }

  private generateSlug(name1: string, name2: string): string {
    const normalized = `${name1}-e-${name2}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return `${normalized}-${Date.now().toString(36)}`;
  }
}
