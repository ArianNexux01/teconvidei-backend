import { Body, Controller, Get, Param, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RolesGuard } from '@modules/auth/infrastructure/guards/roles.guard';
import { Roles } from '@modules/auth/infrastructure/decorators/roles.decorator';
import { CreatePlanDto, UpdatePlanDto, UpdatePricingDto } from '../../application/dtos/billing.dto';
import { PlanService } from '../../application/services/plan.service';
import { PricingService } from '../../application/services/pricing.service';

/** Preços e pacotes: só administradores. */
@ApiTags('admin/billing')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles('ADMIN')
@Controller('admin/billing')
export class AdminBillingController {
  constructor(
    private readonly plans: PlanService,
    private readonly pricing: PricingService,
  ) {}

  @Get('plans')
  @ApiOperation({ summary: 'Planos do catálogo, ativos e desativados' })
  listPlans() {
    return this.plans.listForAdmin();
  }

  @Post('plans')
  @ApiOperation({ summary: 'Criar um plano (por exemplo, um pacote com convites impressos)' })
  createPlan(@Body() dto: CreatePlanDto) {
    return this.plans.create({
      code: dto.code,
      name: dto.name ?? dto.code,
      description: dto.description ?? null,
      priceKz: dto.priceKz ?? 0,
      maxGuests: dto.maxGuests ?? null,
      maxPhotos: dto.maxPhotos ?? null,
      includedPrints: dto.includedPrints ?? 0,
      features: dto.features ?? [],
      isActive: dto.isActive ?? true,
      sortOrder: dto.sortOrder ?? 10,
    });
  }

  @Patch('plans/:id')
  @ApiOperation({ summary: 'Alterar um plano. O novo preço vale para as compras seguintes.' })
  updatePlan(@Param('id') id: string, @Body() dto: UpdatePlanDto) {
    return this.plans.update(id, dto);
  }

  @Get('pricing')
  @ApiOperation({ summary: 'Preço do convite impresso e regras do pacote personalizado' })
  getPricing() {
    return this.pricing.get();
  }

  @Put('pricing')
  @ApiOperation({ summary: 'Alterar o preço do convite impresso e do pacote personalizado' })
  updatePricing(@Body() dto: UpdatePricingDto) {
    return this.pricing.update(dto);
  }
}
