import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RolesGuard } from '@modules/auth/infrastructure/guards/roles.guard';
import { Roles } from '@modules/auth/infrastructure/decorators/roles.decorator';
import { PlatformStatsService } from '../../application/services/platform-stats.service';

const clampInt = (value: string | undefined, fallback: number, min: number, max: number) => {
  const parsed = Number.parseInt(value ?? '', 10);
  if (Number.isNaN(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
};

/** Tudo aqui é exclusivo de administradores (o JWT é validado pelo guard global). */
@ApiTags('admin/platform')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles('ADMIN')
@Controller('admin/platform')
export class PlatformController {
  constructor(private readonly stats: PlatformStatsService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Estatísticas globais da plataforma' })
  getStats() {
    return this.stats.getOverview();
  }

  @Get('users')
  @ApiOperation({ summary: 'Listar utilizadores (paginado, com pesquisa por email)' })
  listUsers(@Query('search') search?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.stats.listUsers({
      search: search?.trim().slice(0, 100) || undefined,
      page: clampInt(page, 1, 1, 100000),
      limit: clampInt(limit, 20, 1, 100),
    });
  }

  @Get('weddings')
  @ApiOperation({ summary: 'Listar eventos (paginado)' })
  listWeddings(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.stats.listWeddings({
      page: clampInt(page, 1, 1, 100000),
      limit: clampInt(limit, 20, 1, 100),
    });
  }
}
