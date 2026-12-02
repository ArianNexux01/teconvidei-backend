import { Type } from 'class-transformer';
import { IsBoolean, IsDate, IsEnum, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { EventType } from '@prisma/client';

const short = 200;
const long = 5000;

export class CreateWeddingDto {
  @IsOptional() @IsEnum(EventType) eventType?: EventType;

  @IsString() @MaxLength(short) coupleName1: string;
  @IsString() @MaxLength(short) coupleName2: string;

  @IsOptional() @Type(() => Date) @IsDate() weddingDate?: Date;
  @IsOptional() @IsString() @MaxLength(20) ceremonyTime?: string;
  @IsOptional() @IsString() @MaxLength(20) receptionTime?: string;
  @IsOptional() @IsString() @MaxLength(short) venueName?: string;
  @IsOptional() @IsString() @MaxLength(500) venueAddress?: string;
  @IsOptional() @IsString() @MaxLength(long) story?: string;
  @IsOptional() @IsString() @MaxLength(short) ceremonyVenue?: string;
  @IsOptional() @IsString() @MaxLength(short) receptionVenue?: string;
  @IsOptional() @IsString() @MaxLength(short) dressCode?: string;
  @IsOptional() @IsString() @MaxLength(60) invitationTemplate?: string;
}

/**
 * Lista explícita de campos editáveis. Campos como ownerId, slug ou status
 * ficam de fora de propósito: com whitelist, o ValidationPipe remove-os.
 */
export class UpdateWeddingDto {
  @IsOptional() @IsEnum(EventType) eventType?: EventType;
  @IsOptional() @IsString() @MaxLength(short) coupleName1?: string;
  @IsOptional() @IsString() @MaxLength(short) coupleName2?: string;
  @IsOptional() @Type(() => Date) @IsDate() weddingDate?: Date;
  @IsOptional() @IsString() @MaxLength(20) ceremonyTime?: string;
  @IsOptional() @IsString() @MaxLength(20) receptionTime?: string;
  @IsOptional() @IsString() @MaxLength(short) venueName?: string;
  @IsOptional() @IsString() @MaxLength(500) venueAddress?: string;
  @IsOptional() @IsString() @MaxLength(long) story?: string;

  @IsOptional() @IsString() @MaxLength(short) ceremonyVenue?: string;
  @IsOptional() @IsString() @MaxLength(500) ceremonyAddress?: string;
  @IsOptional() @IsString() @MaxLength(short) ceremonyCity?: string;
  @IsOptional() @IsString() @MaxLength(short) ceremonyState?: string;
  @IsOptional() @IsString() @MaxLength(30) ceremonyZip?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) ceremonyLat?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) ceremonyLng?: number;
  @IsOptional() @IsString() @MaxLength(1000) ceremonyGoogleMapsLink?: string;

  @IsOptional() @IsString() @MaxLength(short) receptionVenue?: string;
  @IsOptional() @IsString() @MaxLength(500) receptionAddress?: string;
  @IsOptional() @IsString() @MaxLength(short) receptionCity?: string;
  @IsOptional() @IsString() @MaxLength(short) receptionState?: string;
  @IsOptional() @IsString() @MaxLength(30) receptionZip?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) receptionLat?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) receptionLng?: number;
  @IsOptional() @IsString() @MaxLength(1000) receptionGoogleMapsLink?: string;

  @IsOptional() @IsString() @MaxLength(short) dressCode?: string;
  @IsOptional() @IsString() @MaxLength(long) customMessage?: string;
  @IsOptional() @IsString() @MaxLength(60) templateTheme?: string;
  @IsOptional() @IsString() @MaxLength(60) invitationTemplate?: string;

  @IsOptional() @IsBoolean() galleryUploadsOpen?: boolean;
  @IsOptional() @IsBoolean() galleryAutoApprove?: boolean;
}

export class SlugDto {
  /** Endereço da página pública: minúsculas, números e hífens (ex.: maria-e-joao). */
  @IsString() @MinLength(3) @MaxLength(60) @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/, { message: 'Use só letras minúsculas, números e hífens' })
  slug: string;
}

export class TogglePublicDto {
  @IsBoolean() enabled: boolean;
}
