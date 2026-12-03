import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { GuestService } from '../../application/services/guest.service';
import { CreateGuestDto, UpdateGuestDto, ImportGuestsDto, DeleteGuestsDto } from '../../application/dtos/guest.dto';
import { CurrentUser, CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';

@ApiTags('guests')
@ApiBearerAuth()
@Controller('guests')
export class GuestController {
  constructor(private readonly guestService: GuestService) {}

  @Post()
  @ApiOperation({ summary: 'Criar novo convidado' })
  async create(@CurrentUser() user: CurrentUserData, @Body() dto: CreateGuestDto) {
    return this.guestService.create(user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar convidados por casamento' })
  async findByWedding(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string) {
    return this.guestService.findByWedding(user, weddingId);
  }

  @Get('statistics')
  @ApiOperation({ summary: 'Estatísticas de RSVP' })
  async getStatistics(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string) {
    return this.guestService.getStatistics(user, weddingId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obter convidado por ID' })
  async findById(@CurrentUser() user: CurrentUserData, @Param('id') id: string) {
    return this.guestService.findById(user, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Atualizar convidado' })
  async update(
    @CurrentUser() user: CurrentUserData,
    @Param('id') id: string,
    @Body() dto: UpdateGuestDto,
  ) {
    return this.guestService.update(user, id, dto);
  }

  @Post('delete-many')
  @ApiOperation({ summary: 'Remover vários convidados' })
  async deleteMany(
    @CurrentUser() user: CurrentUserData,
    @Query('weddingId') weddingId: string,
    @Body() dto: DeleteGuestsDto,
  ) {
    return this.guestService.deleteMany(user, weddingId, dto.guestIds);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remover convidado' })
  async delete(@CurrentUser() user: CurrentUserData, @Param('id') id: string) {
    return this.guestService.delete(user, id);
  }

  @Post('import-csv')
  @ApiOperation({ summary: 'Importar convidados de CSV' })
  async importCSV(@CurrentUser() user: CurrentUserData, @Body() dto: ImportGuestsDto) {
    return this.guestService.importFromCSV(user, dto.weddingId, dto.data);
  }
}
