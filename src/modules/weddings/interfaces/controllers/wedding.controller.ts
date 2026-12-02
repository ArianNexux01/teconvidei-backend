import { Controller, Get, Post, Put, Body, Param } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { WeddingService } from '../../application/services/wedding.service';
import { CreateWeddingDto, UpdateWeddingDto, TogglePublicDto, SlugDto } from '../../application/dtos/wedding.dto';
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
  async getById(@CurrentUser() user: CurrentUserData, @Param('id') id: string) {
    return this.weddingService.findById(user, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Atualizar casamento' })
  async update(
    @CurrentUser() user: CurrentUserData,
    @Param('id') id: string,
    @Body() dto: UpdateWeddingDto,
  ) {
    return this.weddingService.update(user, id, dto);
  }

  @Put(':id/slug')
  @ApiOperation({ summary: 'Alterar o endereço da página pública' })
  async updateSlug(@CurrentUser() user: CurrentUserData, @Param('id') id: string, @Body() dto: SlugDto) {
    return this.weddingService.updateSlug(user, id, dto.slug);
  }

  @Put(':id/toggle-public')
  @ApiOperation({ summary: 'Ativar/desativar página pública' })
  async togglePublic(
    @CurrentUser() user: CurrentUserData,
    @Param('id') id: string,
    @Body() dto: TogglePublicDto,
  ) {
    return this.weddingService.togglePublicPage(user, id, dto.enabled);
  }
}
