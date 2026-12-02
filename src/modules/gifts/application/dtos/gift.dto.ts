import { IsBoolean, IsEmail, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, IsUrl, Max, MaxLength, Min } from 'class-validator';
import { GiftType } from '@prisma/client';

const URL_OPTIONS = { require_protocol: true, protocols: ['http', 'https'] };

export class CreateGiftDto {
  @IsString() @IsNotEmpty() weddingId: string;
  @IsEnum(GiftType) type: GiftType;
  @IsString() @IsNotEmpty() @MaxLength(200) name: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(1_000_000_000) price?: number;
  @IsOptional() @IsUrl(URL_OPTIONS) @MaxLength(1000) imageUrl?: string;
  @IsOptional() @IsUrl(URL_OPTIONS) @MaxLength(1000) storeUrl?: string;
  @IsOptional() @IsBoolean() isFund?: boolean;
  @IsOptional() @IsNumber() @Min(0) @Max(1_000_000_000) fundGoal?: number;
}

/** O convidado prova quem é com o token pessoal do convite (Guest.invitationToken). */
export class PurchaseGiftDto {
  @IsString() @IsNotEmpty() invitationToken: string;
}

export class ContributeDto {
  @IsString() @IsNotEmpty() invitationToken: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive() @Max(1_000_000) amount: number;
  @IsOptional() @IsString() @MaxLength(500) message?: string;
}
