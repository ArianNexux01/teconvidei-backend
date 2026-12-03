import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max,
  MaxLength, Min,
} from 'class-validator';

export const TABLE_SHAPES = ['round', 'rectangular', 'square'];

export class CreateTableDto {
  @IsString() @IsNotEmpty() weddingId: string;
  @IsString() @IsNotEmpty() @MaxLength(100) name: string;
  @IsOptional() @IsInt() @Min(1) @Max(100) capacity?: number;
  @IsOptional() @IsIn(TABLE_SHAPES) shape?: string;
}

/** Cria várias mesas iguais de uma vez (ex.: 10 mesas redondas de 8). */
export class CreateTablesBulkDto {
  @IsString() @IsNotEmpty() weddingId: string;
  @IsInt() @Min(1) @Max(100) count: number;
  @IsInt() @Min(1) @Max(100) capacity: number;
  @IsOptional() @IsIn(TABLE_SHAPES) shape?: string;
  /** Prefixo do nome; as mesas são numeradas a seguir às existentes. */
  @IsOptional() @IsString() @MaxLength(60) prefix?: string;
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

export class AssignGuestsDto {
  @IsString() @IsNotEmpty() tableId: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @IsString({ each: true }) guestIds: string[];
}

export class AutoAssignDto {
  @IsString() @IsNotEmpty() weddingId: string;
  /** Só quem confirmou presença (por omissão) ou todos os que ainda não têm mesa. */
  @IsOptional() @IsBoolean() onlyConfirmed?: boolean;
}
