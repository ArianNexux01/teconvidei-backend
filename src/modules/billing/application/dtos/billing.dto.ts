import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class CheckoutDto {
  @IsString() @IsNotEmpty() weddingId: string;
  @IsString() @IsNotEmpty() planCode: string;

  /** GPO = Multicaixa Express (pedido no telemóvel); REF = Referência Multicaixa. */
  @IsIn(['GPO', 'REF']) method: 'GPO' | 'REF';

  /** Telemóvel de quem paga, 9 dígitos (ex: 923456789). */
  @Matches(/^\d{9}$/, { message: 'phone deve ter 9 dígitos' }) phone: string;
}

/** Pacote personalizado: o cliente escolhe as quantidades, o servidor calcula o preço. */
export class CustomCheckoutDto {
  @IsString() @IsNotEmpty() weddingId: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) guests: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(100000) prints: number;
  @IsIn(['GPO', 'REF']) method: 'GPO' | 'REF';
  @Matches(/^\d{9}$/, { message: 'phone deve ter 9 dígitos' }) phone: string;
}

const MAX_KZ = 100_000_000;
const nullable = (_: unknown, value: unknown) => value !== null;

/** Campos de um plano que o admin edita. null em maxGuests/maxPhotos = ilimitado. */
export class UpdatePlanDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(60) name?: string;
  @IsOptional() @IsString() @MaxLength(300) description?: string | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(MAX_KZ) priceKz?: number;
  @IsOptional() @ValidateIf(nullable) @Type(() => Number) @IsInt() @Min(1) @Max(1_000_000) maxGuests?: number | null;
  @IsOptional() @ValidateIf(nullable) @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000) maxPhotos?: number | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000) includedPrints?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(12) @IsString({ each: true }) @MaxLength(120, { each: true }) features?: string[];
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(999) sortOrder?: number;
}

export class CreatePlanDto extends UpdatePlanDto {
  /** Identificador fixo (não muda depois): maiúsculas, números e "_". */
  @Matches(/^(?!CUSTOM)[A-Z0-9_]{2,30}$/, { message: 'code: maiúsculas, números e "_" (2 a 30)' }) code: string;
}

export class UpdatePricingDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(100) @Max(1_000_000) printedInvitePriceKz?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(100) @Max(MAX_KZ) voiceBookPriceKz?: number;
  @IsOptional() @IsBoolean() customEnabled?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(MAX_KZ) customBaseKz?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000) customGuestPriceKz?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000) customPrintPriceKz?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000) customMinGuests?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000) customMaxGuests?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000) customMaxPrints?: number;
  @IsOptional() @ValidateIf(nullable) @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000) customMaxPhotos?: number | null;
}
