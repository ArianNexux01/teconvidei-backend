import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { GuestService, CreateGuestDto, UpdateGuestDto } from '../../application/services/guest.service';

@ApiTags('guests')
@ApiBearerAuth()
@Controller('guests')
export class GuestController {
  constructor(private readonly guestService: GuestService) {}

  @Post()
  @ApiOperation({ summary: 'Criar novo convidado' })
  async create(@Body() dto: CreateGuestDto) {
    return this.guestService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar convidados por casamento' })
  async findByWedding(@Query('weddingId') weddingId: string) {
    return this.guestService.findByWedding(weddingId);
  }

  @Get('statistics')
  @ApiOperation({ summary: 'Estatísticas de RSVP' })
  async getStatistics(@Query('weddingId') weddingId: string) {
    return this.guestService.getStatistics(weddingId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obter convidado por ID' })
  async findById(@Param('id') id: string) {
    return this.guestService.findById(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Atualizar convidado' })
  async update(@Param('id') id: string, @Body() dto: UpdateGuestDto) {
    return this.guestService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remover convidado' })
  async delete(@Param('id') id: string) {
    return this.guestService.delete(id);
  }

  @Post('import-csv')
  @ApiOperation({ summary: 'Importar convidados de CSV' })
  async importCSV(@Body('weddingId') weddingId: string, @Body('data') data: any[]) {
    return this.guestService.importFromCSV(weddingId, data);
  }
}

