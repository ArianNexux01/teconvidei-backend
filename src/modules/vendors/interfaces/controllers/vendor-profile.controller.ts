import { Controller, Get, Post, Put, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { VendorProfileService, CreateVendorProfileDto, UpdateVendorProfileDto, SearchVendorsDto } from '../../application/services/vendor-profile.service';
import { CurrentUser, CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';

@ApiTags('vendor-profiles')
@Controller('vendor-profiles')
export class VendorProfileController {
  constructor(private readonly vendorProfileService: VendorProfileService) {}

  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Criar perfil de fornecedor' })
  async create(@CurrentUser() user: CurrentUserData, @Body() dto: Omit<CreateVendorProfileDto, 'userId'>) {
    return this.vendorProfileService.createProfile({
      ...dto,
      userId: user.userId,
    });
  }

  // Rotas específicas DEVEM vir ANTES das rotas com parâmetros dinâmicos
  @Public()
  @Get('search')
  @ApiOperation({ summary: 'Buscar fornecedores' })
  async search(@Query() dto: SearchVendorsDto) {
    return this.vendorProfileService.search(dto);
  }

  @Get('my-profile')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obter meu perfil de fornecedor' })
  async getMyProfile(@CurrentUser() user: CurrentUserData) {
    return this.vendorProfileService.getByUserId(user.userId);
  }

  @Put('my-profile')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualizar meu perfil' })
  async updateMyProfile(@CurrentUser() user: CurrentUserData, @Body() dto: UpdateVendorProfileDto) {
    const profile = await this.vendorProfileService.getByUserId(user.userId);
    if (!profile) {
      throw new Error('Profile not found');
    }
    return this.vendorProfileService.update(profile.id, dto);
  }

  @Public()
  @Get('category/:category')
  @ApiOperation({ summary: 'Listar fornecedores por categoria' })
  async getByCategory(@Param('category') category: string) {
    return this.vendorProfileService.getByCategory(category as any);
  }

  // Esta rota com :id DEVE vir por ÚLTIMO para não capturar 'my-profile', 'search', etc
  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Ver perfil de fornecedor por ID' })
  async getById(@Param('id') id: string) {
    console.log('🔍 Getting vendor profile by ID:', id);
    return this.vendorProfileService.getById(id);
  }

  @Post(':id/contract')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Contratar fornecedor' })
  async contract(
    @Param('id') vendorProfileId: string,
    @Body('weddingId') weddingId: string,
    @Body('estimatedCost') estimatedCost: number,
    @Body('notes') notes?: string,
  ) {
    return this.vendorProfileService.contractVendor(weddingId, vendorProfileId, estimatedCost, notes);
  }

  @Post(':id/review')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Avaliar fornecedor' })
  async review(
    @Param('id') vendorProfileId: string,
    @Body('weddingId') weddingId: string,
    @Body('rating') rating: number,
    @Body('comment') comment?: string,
  ) {
    return this.vendorProfileService.addReview(vendorProfileId, weddingId, rating, comment);
  }
}

