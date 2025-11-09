import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { Wedding, WeddingStatus } from '../../domain/entities/wedding.entity';

export interface CreateWeddingDto {
  coupleName1: string;
  coupleName2: string;
  weddingDate?: Date;
  ceremonyTime?: string;
  receptionTime?: string;
  venueName?: string;
  venueAddress?: string;
  story?: string;
  ceremonyVenue?: string;
  receptionVenue?: string;
  dressCode?: string;
  invitationTemplate?: string;
}

export interface UpdateWeddingDto {
  coupleName1?: string;
  coupleName2?: string;
  weddingDate?: Date;
  ceremonyTime?: string;
  receptionTime?: string;
  venueName?: string;
  venueAddress?: string;
  story?: string;
  ceremonyVenue?: string;
  ceremonyAddress?: string;
  receptionVenue?: string;
  receptionAddress?: string;
  dressCode?: string;
  customMessage?: string;
  templateTheme?: string;
  invitationTemplate?: string;
}

@Injectable()
export class WeddingService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateWeddingDto) {
    const slug = this.generateSlug(dto.coupleName1, dto.coupleName2);

    return this.prisma.wedding.create({
      data: {
        coupleName1: dto.coupleName1,
        coupleName2: dto.coupleName2,
        weddingDate: dto.weddingDate,
        ceremonyVenue: dto.ceremonyVenue,
        receptionVenue: dto.receptionVenue,
        dressCode: dto.dressCode,
        slug,
        status: WeddingStatus.PLANNING,
        publicPageEnabled: false,
        templateTheme: 'romantic',
        ownerId: userId,
      },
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

  async findById(id: string) {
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

  async update(id: string, dto: UpdateWeddingDto) {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔍 UPDATE WEDDING - Service');
    console.log('📋 Wedding ID:', id);
    console.log('📦 DTO recebido:', JSON.stringify(dto, null, 2));
    console.log('📊 Campos presentes:', Object.keys(dto).join(', '));
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

    // Filtrar campos undefined (mantém null para permitir limpeza de campos)
    const cleanData = Object.fromEntries(
      Object.entries(dto).filter(([_, v]) => v !== undefined)
    );

    console.log('✅ Dados limpos (sem undefined):', JSON.stringify(cleanData, null, 2));
    console.log('📊 Campos a serem atualizados:', Object.keys(cleanData).join(', '));

    try {
      const updated = await this.prisma.wedding.update({
        where: { id },
        data: cleanData,
      });

      console.log('💾 Wedding atualizado com sucesso!');
      console.log('✅ ID:', updated.id);
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

      return updated;
    } catch (error) {
      console.error('❌ Erro ao atualizar wedding:', error);
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      throw error;
    }
  }

  async togglePublicPage(id: string, enabled: boolean) {
    return this.prisma.wedding.update({
      where: { id },
      data: { publicPageEnabled: enabled },
    });
  }

  private generateSlug(name1: string, name2: string): string {
    const normalized = `${name1}-e-${name2}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return `${normalized}-${Date.now().toString(36)}`;
  }
}

