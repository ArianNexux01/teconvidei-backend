import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { SeatingService, CreateTableDto, UpdateTableDto } from '../../application/services/seating.service';

@ApiTags('seating')
@ApiBearerAuth()
@Controller('seating')
export class SeatingController {
  constructor(private readonly seatingService: SeatingService) {}

  @Post('tables')
  @ApiOperation({ summary: 'Criar nova mesa' })
  async createTable(@Body() dto: CreateTableDto) {
    return this.seatingService.createTable(dto);
  }

  @Get('tables')
  @ApiOperation({ summary: 'Listar mesas por casamento' })
  async findTables(@Query('weddingId') weddingId: string) {
    return this.seatingService.findTablesByWedding(weddingId);
  }

  @Put('tables/:id')
  @ApiOperation({ summary: 'Atualizar mesa' })
  async updateTable(@Param('id') id: string, @Body() dto: UpdateTableDto) {
    return this.seatingService.updateTable(id, dto);
  }

  @Delete('tables/:id')
  @ApiOperation({ summary: 'Remover mesa' })
  async deleteTable(@Param('id') id: string) {
    return this.seatingService.deleteTable(id);
  }

  @Put('assign')
  @ApiOperation({ summary: 'Atribuir convidado a mesa' })
  async assignGuest(@Body('guestId') guestId: string, @Body('tableId') tableId: string) {
    return this.seatingService.assignGuestToTable(guestId, tableId);
  }

  @Put('unassign/:guestId')
  @ApiOperation({ summary: 'Remover convidado da mesa' })
  async unassignGuest(@Param('guestId') guestId: string) {
    return this.seatingService.unassignGuestFromTable(guestId);
  }

  @Get('auto-suggest')
  @ApiOperation({ summary: 'Sugerir arranjo automático de mesas' })
  async autoSuggest(@Query('weddingId') weddingId: string) {
    return this.seatingService.autoSuggestSeating(weddingId);
  }
}

