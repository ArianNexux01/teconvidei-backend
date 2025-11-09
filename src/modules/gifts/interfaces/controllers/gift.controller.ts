import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { GiftService, CreateGiftDto } from '../../application/services/gift.service';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';

@ApiTags('gifts')
@Controller('gifts')
export class GiftController {
  constructor(private readonly giftService: GiftService) {}

  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Criar presente' })
  async create(@Body() dto: CreateGiftDto) {
    return this.giftService.create(dto);
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'Listar presentes (público)' })
  async findByWedding(@Query('weddingId') weddingId: string) {
    return this.giftService.findByWedding(weddingId);
  }

  @Public()
  @Put(':id/purchase')
  @ApiOperation({ summary: 'Marcar presente como comprado' })
  async markAsPurchased(@Param('id') id: string, @Body('purchasedBy') purchasedBy: string) {
    return this.giftService.markAsPurchased(id, purchasedBy);
  }

  @Public()
  @Post(':id/contribute')
  @ApiOperation({ summary: 'Contribuir para fundo' })
  async contribute(
    @Param('id') id: string,
    @Body('guestName') guestName: string,
    @Body('guestEmail') guestEmail: string,
    @Body('amount') amount: number,
  ) {
    return this.giftService.contributeToFund(id, guestName, guestEmail, amount);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remover presente' })
  async delete(@Param('id') id: string) {
    return this.giftService.delete(id);
  }
}

