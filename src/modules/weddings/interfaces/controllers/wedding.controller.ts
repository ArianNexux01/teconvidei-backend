import { Controller, Get, Post, Put, Body, Param } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { WeddingService, CreateWeddingDto, UpdateWeddingDto } from '../../application/services/wedding.service';
import { CurrentUser, CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';

@ApiTags('weddings')
@ApiBearerAuth()
@Controller('weddings')
export class WeddingController {
  constructor(private readonly weddingService: WeddingService) {}

  @Post()
  @ApiOperation({ summary: 'Criar novo casamento' })
  async create(@CurrentUser() user: CurrentUserData, @Body() dto: CreateWeddingDto) {
    return this.weddingService.create(user.userId, dto);
  }

  @Get('my-wedding')
  @ApiOperation({ summary: 'Obter casamento do usuário' })
  async getMyWedding(@CurrentUser() user: CurrentUserData) {
    return this.weddingService.findByUser(user.userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obter casamento por ID' })
  async getById(@Param('id') id: string) {
    return this.weddingService.findById(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Atualizar casamento' })
  async update(@Param('id') id: string, @Body() dto: UpdateWeddingDto) {
    return this.weddingService.update(id, dto);
  }

  @Put(':id/toggle-public')
  @ApiOperation({ summary: 'Ativar/desativar página pública' })
  async togglePublic(@Param('id') id: string, @Body('enabled') enabled: boolean) {
    return this.weddingService.togglePublicPage(id, enabled);
  }
}

