import { Injectable, Logger, NotFoundException, BadRequestException, OnApplicationBootstrap } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { syncTemplateCatalog } from '../template-catalog';

export interface CreateTemplateDto {
  name: string;
  displayName: string;
  description?: string;
  category?: string;
  htmlContent: string;
  preview?: string;
  colors?: string[];
  tags?: string[];
  isDefault?: boolean;
}

export interface UpdateTemplateDto {
  displayName?: string;
  description?: string;
  category?: string;
  htmlContent?: string;
  preview?: string;
  colors?: string[];
  tags?: string[];
  isActive?: boolean;
  isDefault?: boolean;
}

@Injectable()
export class TemplateService implements OnApplicationBootstrap {
  private readonly logger = new Logger(TemplateService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Os modelos vêm com o código (pasta templates). Ao arrancar, cria na base de dados os que
   * faltam, para que uma base nova (produção, por exemplo) não fique sem modelos. Não altera os
   * que já existem, por isso as edições feitas no painel admin mantêm-se.
   */
  async onApplicationBootstrap() {
    try {
      const result = await syncTemplateCatalog(this.prisma);
      if (result.created.length > 0) {
        this.logger.log(`Modelos de convite criados: ${result.created.length} de ${result.total} (${result.created.join(', ')})`);
      }
      for (const { name, error } of result.failed) {
        this.logger.error(`Modelo de convite ${name} não carregado: ${error}`);
      }
    } catch (error) {
      this.logger.error(`Não foi possível sincronizar os modelos de convite: ${(error as Error).message}`);
    }
  }

  /**
   * Listar todos os templates (admin)
   */
  async findAll(includeInactive = false) {
    return this.prisma.invitationTemplate.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [
        { isDefault: 'desc' },
        { createdAt: 'desc' },
      ],
    });
  }

  /**
   * Listar templates ativos (para usuários)
   */
  async findActive() {
    return this.prisma.invitationTemplate.findMany({
      where: { isActive: true },
      orderBy: [
        { isDefault: 'desc' },
        { displayName: 'asc' },
      ],
      select: {
        id: true,
        name: true,
        displayName: true,
        description: true,
        category: true,
        preview: true,
        colors: true,
        tags: true,
        isDefault: true,
      },
    });
  }

  /**
   * Buscar template por ID
   */
  async findById(id: string) {
    const template = await this.prisma.invitationTemplate.findUnique({
      where: { id },
    });

    if (!template) {
      throw new NotFoundException('Template não encontrado');
    }

    return template;
  }

  /**
   * Buscar template por nome (slug)
   */
  async findByName(name: string) {
    const template = await this.prisma.invitationTemplate.findUnique({
      where: { name },
    });

    if (!template) {
      throw new NotFoundException('Template não encontrado');
    }

    return template;
  }

  /**
   * Criar novo template (admin only)
   */
  async create(dto: CreateTemplateDto, adminId: string) {
    // Verificar se nome já existe
    const existing = await this.prisma.invitationTemplate.findUnique({
      where: { name: dto.name },
    });

    if (existing) {
      throw new BadRequestException(`Template com nome "${dto.name}" já existe`);
    }

    // Se marcar como padrão, desmarcar outros
    if (dto.isDefault) {
      await this.prisma.invitationTemplate.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }

    return this.prisma.invitationTemplate.create({
      data: {
        name: dto.name,
        displayName: dto.displayName,
        description: dto.description,
        category: dto.category,
        htmlContent: dto.htmlContent,
        preview: dto.preview || '📄',
        colors: dto.colors || [],
        tags: dto.tags || [],
        isDefault: dto.isDefault || false,
        createdBy: adminId,
      },
    });
  }

  /**
   * Atualizar template (admin only)
   */
  async update(id: string, dto: UpdateTemplateDto) {
    const template = await this.findById(id);

    // Se marcar como padrão, desmarcar outros
    if (dto.isDefault) {
      await this.prisma.invitationTemplate.updateMany({
        where: { 
          isDefault: true,
          id: { not: id },
        },
        data: { isDefault: false },
      });
    }

    return this.prisma.invitationTemplate.update({
      where: { id },
      data: dto,
    });
  }

  /**
   * Deletar template (admin only)
   */
  async delete(id: string) {
    const template = await this.findById(id);

    if (template.isDefault) {
      throw new BadRequestException('Não é possível deletar o template padrão');
    }

    return this.prisma.invitationTemplate.delete({
      where: { id },
    });
  }

  /**
   * Ativar/desativar template
   */
  async toggleActive(id: string) {
    const template = await this.findById(id);

    return this.prisma.invitationTemplate.update({
      where: { id },
      data: { isActive: !template.isActive },
    });
  }

  /**
   * Definir template como padrão
   */
  async setAsDefault(id: string) {
    await this.findById(id);

    // Desmarcar todos os outros
    await this.prisma.invitationTemplate.updateMany({
      where: { isDefault: true },
      data: { isDefault: false },
    });

    // Marcar este como padrão
    return this.prisma.invitationTemplate.update({
      where: { id },
      data: { isDefault: true, isActive: true },
    });
  }

  /**
   * Estatísticas de templates
   */
  async getStats() {
    const [total, active, inactive, byCategory] = await Promise.all([
      this.prisma.invitationTemplate.count(),
      this.prisma.invitationTemplate.count({ where: { isActive: true } }),
      this.prisma.invitationTemplate.count({ where: { isActive: false } }),
      this.prisma.invitationTemplate.groupBy({
        by: ['category'],
        _count: true,
      }),
    ]);

    return {
      total,
      active,
      inactive,
      byCategory,
    };
  }
}

