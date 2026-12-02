import { IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export const TABLE_SHAPES = ['round', 'rectangular', 'square'];

export class CreateTableDto {
  @IsString() @IsNotEmpty() weddingId: string;
  @IsString() @IsNotEmpty() @MaxLength(100) name: string;
  @IsOptional() @IsInt() @Min(1) @Max(100) capacity?: number;
  @IsOptional() @IsIn(TABLE_SHAPES) shape?: string;
}

export class UpdateTableDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(100) name?: string;
  @IsOptional() @IsInt() @Min(1) @Max(100) capacity?: number;
  @IsOptional() @IsIn(TABLE_SHAPES) shape?: string;
  @IsOptional() @IsNumber() positionX?: number;
  @IsOptional() @IsNumber() positionY?: number;
}

export class AssignGuestDto {
  @IsString() @IsNotEmpty() guestId: string;
  @IsString() @IsNotEmpty() tableId: string;
}
