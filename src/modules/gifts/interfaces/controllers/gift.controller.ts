import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { GiftService } from '../../application/services/gift.service';
import { CreateGiftDto, PurchaseGiftDto, ContributeDto } from '../../application/dtos/gift.dto';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';
import { CurrentUser, CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';

@ApiTags('gifts')
@Controller('gifts')
export class GiftController {
  constructor(private readonly giftService: GiftService) {}

  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Criar presente' })
  async create(@CurrentUser() user: CurrentUserData, @Body() dto: CreateGiftDto) {
    return this.giftService.create(user, dto);
  }

  @Get()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar presentes do casamento, com transações (casal)' })
  async findByWedding(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string) {
    return this.giftService.findByWedding(user, weddingId);
  }

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'Listar presentes (público, sem dados de quem contribuiu)' })
  async findPublicByWedding(@Query('weddingId') weddingId: string) {
    return this.giftService.findPublicByWedding(weddingId);
  }

  @Public()
  @Put(':id/purchase')
  @ApiOperation({ summary: 'Marcar presente como comprado (requer token do convite)' })
  async markAsPurchased(@Param('id') id: string, @Body() dto: PurchaseGiftDto) {
    return this.giftService.markAsPurchased(id, dto.invitationToken);
  }

  @Public()
  @Post(':id/contribute')
  @ApiOperation({ summary: 'Contribuir para fundo (requer token do convite)' })
  async contribute(@Param('id') id: string, @Body() dto: ContributeDto) {
    return this.giftService.contributeToFund(id, dto.invitationToken, dto.amount, dto.message);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remover presente' })
  async delete(@CurrentUser() user: CurrentUserData, @Param('id') id: string) {
    return this.giftService.delete(user, id);
  }
}
