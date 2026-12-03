import { Body, Controller, Get, Headers, HttpCode, Param, ParseEnumPipe, Post, Query, RawBodyRequest, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Request } from 'express';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';
import { CurrentUser, CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { CheckoutDto, CustomCheckoutDto } from '../../application/dtos/billing.dto';
import { PricingService } from '../../application/services/pricing.service';
import { PlanService } from '../../application/services/plan.service';
import { EntitlementsService } from '../../application/services/entitlements.service';
import { PaymentService } from '../../application/services/payment.service';

enum SimulatedOutcome {
  paid = 'paid',
  failed = 'failed',
  cancelled = 'cancelled',
  expired = 'expired',
}

@ApiTags('billing')
@Controller()
export class BillingController {
  constructor(
    private readonly plans: PlanService,
    private readonly entitlements: EntitlementsService,
    private readonly payments: PaymentService,
    private readonly access: AccessService,
    private readonly pricing: PricingService,
  ) {}

  @Public()
  @Get('plans')
  @ApiOperation({ summary: 'Planos disponíveis (público)' })
  listPlans() {
    return this.plans.listActive();
  }

  @Public()
  @Get('plans/custom')
  @ApiOperation({ summary: 'Preços para montar um pacote personalizado (público)' })
  customPricing() {
    return this.pricing.publicCustomPricing();
  }

  @ApiBearerAuth()
  @Get('billing/entitlements')
  @ApiOperation({ summary: 'Plano, limites e utilização de um casamento' })
  async getEntitlements(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);
    return this.entitlements.getForWedding(weddingId);
  }

  @ApiBearerAuth()
  @Post('payments/checkout')
  @ApiOperation({ summary: 'Iniciar o pagamento de um plano (Multicaixa Express ou Referência)' })
  checkout(@CurrentUser() user: CurrentUserData, @Body() dto: CheckoutDto) {
    return this.payments.checkout(user, dto);
  }

  @ApiBearerAuth()
  @Post('payments/checkout/custom')
  @ApiOperation({ summary: 'Pagar um pacote personalizado (convidados digitais + convites impressos)' })
  checkoutCustom(@CurrentUser() user: CurrentUserData, @Body() dto: CustomCheckoutDto) {
    return this.payments.checkoutCustom(user, dto);
  }

  @ApiBearerAuth()
  @Get('payments/:id')
  @ApiOperation({ summary: 'Estado de um pagamento' })
  getPayment(@CurrentUser() user: CurrentUserData, @Param('id') id: string) {
    return this.payments.getStatus(user, id);
  }

  @ApiBearerAuth()
  @Post('payments/:id/simulate/:outcome')
  @HttpCode(200)
  @ApiOperation({ summary: 'Só em modo de simulação: força o resultado de um pagamento' })
  simulate(
    @CurrentUser() user: CurrentUserData,
    @Param('id') id: string,
    @Param('outcome', new ParseEnumPipe(SimulatedOutcome)) outcome: SimulatedOutcome,
  ) {
    return this.payments.simulateOutcome(user, id, outcome);
  }

  /** Webhook da Eterim. Público, mas protegido pela assinatura HMAC sobre o corpo cru. */
  @Public()
  @SkipThrottle()
  @Post('payments/webhooks/eterim')
  @HttpCode(200)
  @ApiOperation({ summary: 'Webhook da Eterim Pays' })
  webhook(@Req() req: RawBodyRequest<Request>, @Headers('x-eterim-signature') signature?: string) {
    return this.payments.handleWebhook(req.rawBody, signature);
  }
}
