import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { BudgetService, CreateBudgetItemDto, UpdateBudgetItemDto } from '../../application/services/budget.service';

@ApiTags('budget')
@ApiBearerAuth()
@Controller('budget')
export class BudgetController {
  constructor(private readonly budgetService: BudgetService) {}

  @Post()
  @ApiOperation({ summary: 'Criar item de orçamento' })
  async create(@Body() dto: CreateBudgetItemDto) {
    return this.budgetService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar itens de orçamento' })
  async findByWedding(@Query('weddingId') weddingId: string) {
    return this.budgetService.findByWedding(weddingId);
  }

  @Get('summary')
  @ApiOperation({ summary: 'Obter resumo do orçamento' })
  async getSummary(@Query('weddingId') weddingId: string) {
    return this.budgetService.getSummary(weddingId);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Atualizar item de orçamento' })
  async update(@Param('id') id: string, @Body() dto: UpdateBudgetItemDto) {
    return this.budgetService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remover item de orçamento' })
  async delete(@Param('id') id: string) {
    return this.budgetService.delete(id);
  }
}

