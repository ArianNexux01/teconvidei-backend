import { Body, Controller, Get, HttpCode, Param, ParseEnumPipe, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { PrintOrderKind, PrintOrderStatus } from '@prisma/client';
import { CurrentUser, CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';
import { RolesGuard } from '@modules/auth/infrastructure/guards/roles.guard';
import { Roles } from '@modules/auth/infrastructure/decorators/roles.decorator';
import { PrintOrderService } from '../application/print-order.service';
import { CreatePrintOrderDto, PrintOrderCheckoutDto, UpdatePrintOrderStatusDto } from '../application/print-order.dto';
import { CreateVoiceBookOrderDto } from '@modules/voice-book/application/voice-book.dto';

@ApiTags('print-orders')
@Controller('print-orders')
export class PrintOrderController {
  constructor(private readonly orders: PrintOrderService) {}

  @Public()
  @Get('pricing')
  @ApiOperation({ summary: 'Preço por convite impresso (público)' })
  pricing() {
    return this.orders.pricing();
  }

  @ApiBearerAuth()
  @Get('credits')
  @ApiOperation({ summary: 'Convites impressos incluídos no pacote do evento, usados e disponíveis' })
  credits(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string) {
    return this.orders.credits(user, weddingId);
  }

  @ApiBearerAuth()
  @Get()
  @ApiOperation({ summary: 'Encomendas de um evento (convites impressos, ou kind=VOICE_BOOK para o livro de vozes)' })
  list(
    @CurrentUser() user: CurrentUserData,
    @Query('weddingId') weddingId: string,
    @Query('kind', new ParseEnumPipe(PrintOrderKind, { optional: true })) kind?: PrintOrderKind,
  ) {
    return this.orders.listForWedding(user, weddingId, kind);
  }

  @ApiBearerAuth()
  @Post('voice-book')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Encomendar o livro de vozes impresso (fica à espera de pagamento)' })
  createVoiceBook(@CurrentUser() user: CurrentUserData, @Body() dto: CreateVoiceBookOrderDto) {
    return this.orders.createVoiceBook(user, dto);
  }

  @ApiBearerAuth()
  @Post()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Criar uma encomenda de convites impressos (fica à espera de pagamento)' })
  create(@CurrentUser() user: CurrentUserData, @Body() dto: CreatePrintOrderDto) {
    return this.orders.create(user, dto);
  }

  @ApiBearerAuth()
  @Post(':id/checkout')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Pagar uma encomenda (Multicaixa Express ou Referência)' })
  checkout(@CurrentUser() user: CurrentUserData, @Param('id') id: string, @Body() dto: PrintOrderCheckoutDto) {
    return this.orders.checkout(user, id, dto);
  }

  @ApiBearerAuth()
  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cancelar uma encomenda ainda por pagar' })
  cancel(@CurrentUser() user: CurrentUserData, @Param('id') id: string) {
    return this.orders.cancel(user, id);
  }
}

/** Produção dos convites impressos: só administradores. */
@ApiTags('admin/print-orders')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles('ADMIN')
@Controller('admin/print-orders')
export class AdminPrintOrderController {
  constructor(private readonly orders: PrintOrderService) {}

  @Get()
  @ApiOperation({ summary: 'Todas as encomendas de convites impressos' })
  list(@Query('status', new ParseEnumPipe(PrintOrderStatus, { optional: true })) status?: PrintOrderStatus) {
    return this.orders.listAll(status);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Avançar o estado de produção de uma encomenda' })
  updateStatus(@Param('id') id: string, @Body() dto: UpdatePrintOrderStatusDto) {
    return this.orders.updateStatus(id, dto);
  }

  @Get(':id/pdf')
  @ApiOperation({ summary: 'PDF para a gráfica: um convite personalizado por página' })
  async pdf(@Param('id') id: string, @Res() res: Response) {
    const { buffer, filename } = await this.orders.printFile(id);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }
}
