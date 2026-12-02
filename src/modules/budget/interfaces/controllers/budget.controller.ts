import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { BudgetService } from '../../application/services/budget.service';
import { CreateBudgetItemDto, UpdateBudgetItemDto } from '../../application/dtos/budget.dto';
import { CurrentUser, CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';

@ApiTags('budget')
@ApiBearerAuth()
@Controller('budget')
export class BudgetController {
  constructor(private readonly budgetService: BudgetService) {}

  @Post()
  @ApiOperation({ summary: 'Criar item de orçamento' })
  async create(@CurrentUser() user: CurrentUserData, @Body() dto: CreateBudgetItemDto) {
    return this.budgetService.create(user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar itens de orçamento' })
  async findByWedding(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string) {
    return this.budgetService.findByWedding(user, weddingId);
  }

  @Get('summary')
  @ApiOperation({ summary: 'Obter resumo do orçamento' })
  async getSummary(@CurrentUser() user: CurrentUserData, @Query('weddingId') weddingId: string) {
    return this.budgetService.getSummary(user, weddingId);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Atualizar item de orçamento' })
  async update(
    @CurrentUser() user: CurrentUserData,
    @Param('id') id: string,
    @Body() dto: UpdateBudgetItemDto,
  ) {
    return this.budgetService.update(user, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remover item de orçamento' })
  async delete(@CurrentUser() user: CurrentUserData, @Param('id') id: string) {
    return this.budgetService.delete(user, id);
  }
}
