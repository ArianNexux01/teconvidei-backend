import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { SeatingService } from '../../application/services/seating.service';
import {
  CreateTableDto, UpdateTableDto, AssignGuestDto, AssignGuestsDto, AutoAssignDto, CreateTablesBulkDto,
  CreateSeatingRuleDto, OptimizeSeatingDto,
} from '../../application/dtos/seating.dto';
import { CurrentUser, CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';

@ApiTags('seating')
@ApiBearerAuth()
@Controller('seating')
export class SeatingController {
  constructor(private readonly seatingService: SeatingService) {}

  @Post('tables')
  @ApiOperation({ summary: 'Criar nova mesa' })
  async createTable(@CurrentUser() user: CurrentUserData, @Body() dto: CreateTableDto) {
    return this.seatingService.createTable(user, dto);
  }

  @Post('tables/bulk')
  @ApiOperation({ summary: 'Criar várias mesas iguais, numeradas' })
  async createTablesBulk(@CurrentUser() user: CurrentUserData, @Body() dto: CreateTablesBulkDto) {
    return this.seatingService.createTablesBulk(user, dto);
  }

  @Get('tables')
  @ApiOperation({ summary: 'Listar mesas por casamento' })
  async findTables(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string) {
    return this.seatingService.findTablesByWedding(user, weddingId);
  }

  @Put('tables/:id')
  @ApiOperation({ summary: 'Atualizar mesa' })
  async updateTable(
    @CurrentUser() user: CurrentUserData,
    @Param('id') id: string,
    @Body() dto: UpdateTableDto,
  ) {
    return this.seatingService.updateTable(user, id, dto);
  }

  @Delete('tables/:id')
  @ApiOperation({ summary: 'Remover mesa' })
  async deleteTable(@CurrentUser() user: CurrentUserData, @Param('id') id: string) {
    return this.seatingService.deleteTable(user, id);
  }

  @Put('assign')
  @ApiOperation({ summary: 'Atribuir convidado a mesa' })
  async assignGuest(@CurrentUser() user: CurrentUserData, @Body() dto: AssignGuestDto) {
    return this.seatingService.assignGuestToTable(user, dto.guestId, dto.tableId);
  }

  @Put('assign-many')
  @ApiOperation({ summary: 'Sentar vários convidados na mesma mesa (respeita os lugares livres)' })
  async assignGuests(@CurrentUser() user: CurrentUserData, @Body() dto: AssignGuestsDto) {
    return this.seatingService.assignGuests(user, dto.tableId, dto.guestIds);
  }

  @Post('auto-assign')
  @ApiOperation({ summary: 'Distribuir automaticamente quem não tem mesa, mantendo os grupos juntos' })
  async autoAssign(@CurrentUser() user: CurrentUserData, @Body() dto: AutoAssignDto) {
    return this.seatingService.autoAssign(user, dto.weddingId, dto.onlyConfirmed ?? true);
  }

  @Put('unassign/:guestId')
  @ApiOperation({ summary: 'Remover convidado da mesa' })
  async unassignGuest(@CurrentUser() user: CurrentUserData, @Param('guestId') guestId: string) {
    return this.seatingService.unassignGuestFromTable(user, guestId);
  }

  @Get('auto-suggest')
  @ApiOperation({ summary: 'Sugerir arranjo automático de mesas' })
  async autoSuggest(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string) {
    return this.seatingService.autoSuggestSeating(user, weddingId);
  }

  // ---------- Mesas sem conflitos ----------

  @Get('rules')
  @ApiOperation({ summary: 'Regras "juntos" e "separados" do evento (privadas do casal)' })
  async listRules(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string) {
    return this.seatingService.listRules(user, weddingId);
  }

  @Post('rules')
  @ApiOperation({ summary: 'Criar ou substituir a regra de um par de convidados' })
  async upsertRule(@CurrentUser() user: CurrentUserData, @Body() dto: CreateSeatingRuleDto) {
    return this.seatingService.upsertRule(user, dto);
  }

  @Delete('rules/:id')
  @ApiOperation({ summary: 'Remover uma regra' })
  async deleteRule(@CurrentUser() user: CurrentUserData, @Param('id') id: string) {
    return this.seatingService.deleteRule(user, id);
  }

  @Get('conflicts')
  @ApiOperation({ summary: 'Regras quebradas na distribuição atual e pedidos do RSVP' })
  async conflicts(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string) {
    return this.seatingService.conflicts(user, weddingId);
  }

  @Post('optimize')
  @ApiOperation({ summary: 'Propor (ou aplicar) uma distribuição que respeita lugares e regras' })
  async optimize(@CurrentUser() user: CurrentUserData, @Body() dto: OptimizeSeatingDto) {
    return this.seatingService.optimize(user, dto);
  }
}
