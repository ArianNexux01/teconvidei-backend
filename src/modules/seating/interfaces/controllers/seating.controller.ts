import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { SeatingService } from '../../application/services/seating.service';
import { CreateTableDto, UpdateTableDto, AssignGuestDto } from '../../application/dtos/seating.dto';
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
}
