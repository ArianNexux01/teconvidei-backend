import { Type } from 'class-transformer';
import { IsBoolean, IsDate, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { BudgetCategory } from '@prisma/client';

const MAX_MONEY = 1_000_000_000;

export class CreateBudgetItemDto {
  @IsString() @IsNotEmpty() weddingId: string;
  @IsEnum(BudgetCategory) category: BudgetCategory;
  @IsString() @IsNotEmpty() @MaxLength(200) name: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsNumber() @Min(0) @Max(MAX_MONEY) estimatedCost: number;
}

export class UpdateBudgetItemDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200) name?: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONEY) estimatedCost?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONEY) actualCost?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONEY) paid?: number;
  @IsOptional() @IsBoolean() isPaid?: boolean;
  @IsOptional() @Type(() => Date) @IsDate() paymentDate?: Date;
}
