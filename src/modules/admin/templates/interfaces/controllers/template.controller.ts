import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { TemplateService, CreateTemplateDto, UpdateTemplateDto } from '../../application/services/template.service';
import { JwtAuthGuard } from '@modules/auth/infrastructure/guards/jwt-auth.guard';
import { RolesGuard } from '@modules/auth/infrastructure/guards/roles.guard';
import { Roles } from '@modules/auth/infrastructure/decorators/roles.decorator';
import { CurrentUser, CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';

@ApiTags('admin/templates')
@Controller('admin/templates')
export class TemplateController {
  constructor(private readonly templateService: TemplateService) {}

  // ==================== ENDPOINTS PÚBLICOS ====================

  @Public()
  @Get('active')
  @ApiOperation({ summary: 'Listar templates ativos (público)' })
  async findActive() {
    return this.templateService.findActive();
  }

  @Public()
  @Get('by-name/:name')
  @ApiOperation({ summary: 'Buscar template por nome (público)' })
  async findByName(@Param('name') name: string) {
    return this.templateService.findByName(name);
  }

  // ==================== ENDPOINTS ADMIN ====================

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Get()
  @ApiOperation({ summary: 'Listar todos os templates (admin)' })
  @ApiQuery({ name: 'includeInactive', required: false, type: Boolean })
  async findAll(@Query('includeInactive') includeInactive?: string) {
    return this.templateService.findAll(includeInactive === 'true');
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Get('stats')
  @ApiOperation({ summary: 'Estatísticas de templates (admin)' })
  async getStats() {
    return this.templateService.getStats();
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Get(':id')
  @ApiOperation({ summary: 'Buscar template por ID (admin)' })
  async findById(@Param('id') id: string) {
    return this.templateService.findById(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Post()
  @ApiOperation({ summary: 'Criar novo template (admin)' })
  async create(
    @Body() dto: CreateTemplateDto,
    @CurrentUser() user: CurrentUserData,
  ) {
    return this.templateService.create(dto, user.userId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Put(':id')
  @ApiOperation({ summary: 'Atualizar template (admin)' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateTemplateDto,
  ) {
    return this.templateService.update(id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Put(':id/toggle-active')
  @ApiOperation({ summary: 'Ativar/desativar template (admin)' })
  async toggleActive(@Param('id') id: string) {
    return this.templateService.toggleActive(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Put(':id/set-default')
  @ApiOperation({ summary: 'Definir como template padrão (admin)' })
  async setAsDefault(@Param('id') id: string) {
    return this.templateService.setAsDefault(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Delete(':id')
  @ApiOperation({ summary: 'Deletar template (admin)' })
  async delete(@Param('id') id: string) {
    return this.templateService.delete(id);
  }
}

