import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const digitsOnly = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/[\s-]/g, '') : value);

export class VoiceBookSettingsDto {
  @IsString() @IsNotEmpty() weddingId: string;
  @IsBoolean() open: boolean;
}

export class UpdateVoiceMessageDto {
  @IsOptional() @IsBoolean() includeInBook?: boolean;
  /** Texto escrito ou corrigido pelo casal; vazio apaga. */
  @IsOptional() @IsString() @MaxLength(3000) transcript?: string;
  @IsOptional() @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(120) authorName?: string;
  /** Foto da página no livro; null volta à sugestão automática. */
  @IsOptional() @ValidateIf((_, value) => value !== null) @IsString() photoId?: string | null;
}

/** Campos de texto do envio da mensagem de voz (o áudio vai no multipart). */
export class RecordVoiceMessageDto {
  @IsOptional() @Transform(trim) @IsString() @MaxLength(120) name?: string;
  /** Código do convite (opcional): liga a mensagem ao convidado. */
  @IsOptional() @IsString() @MaxLength(20) code?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(3600) durationSec?: number;
}

export class CreateVoiceBookOrderDto {
  @IsString() @IsNotEmpty() weddingId: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(20) copies: number;

  @IsIn(['DELIVERY', 'PICKUP']) deliveryMethod: 'DELIVERY' | 'PICKUP';
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(120) recipientName: string;

  @Transform(digitsOnly)
  @Matches(/^\+?\d{9,15}$/, { message: 'Telefone de contacto inválido' })
  recipientPhone: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(300) deliveryAddress?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(500) notes?: string;
}
