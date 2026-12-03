import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength,
  ValidateNested,
} from 'class-validator';
import { GuestType, RSVPStatus } from '@prisma/client';

export class CreateGuestDto {
  @IsString() @IsNotEmpty() weddingId: string;
  @IsString() @IsNotEmpty() @MaxLength(100) firstName: string;
  /** Opcional: muitos convidados são registados só com um nome. */
  @IsOptional() @IsString() @MaxLength(100) lastName?: string;
  @IsOptional() @IsEmail() @MaxLength(200) email?: string;
  @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @IsOptional() @IsEnum(GuestType) guestType?: GuestType;
  @IsOptional() @IsBoolean() plusOne?: boolean;
  @IsOptional() @IsString() @MaxLength(200) plusOneName?: string;
  @IsOptional() @IsString() @MaxLength(100) familyGroup?: string;
  @IsOptional() @IsString() @MaxLength(500) dietaryRestrictions?: string;
  @IsOptional() @IsString() @MaxLength(500) allergies?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @IsOptional() @IsString() tableId?: string;
}

export class DeleteGuestsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsString({ each: true }) guestIds: string[];
}

export class UpdateGuestDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(100) firstName?: string;
  @IsOptional() @IsString() @MaxLength(100) lastName?: string;
  @IsOptional() @IsEmail() @MaxLength(200) email?: string;
  @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @IsOptional() @IsEnum(RSVPStatus) rsvpStatus?: RSVPStatus;
  @IsOptional() @IsBoolean() plusOne?: boolean;
  @IsOptional() @IsString() @MaxLength(200) plusOneName?: string;
  @IsOptional() @IsBoolean() attendingCeremony?: boolean;
  @IsOptional() @IsBoolean() attendingReception?: boolean;
  @IsOptional() @IsString() @MaxLength(500) dietaryRestrictions?: string;
  @IsOptional() @IsString() @MaxLength(500) allergies?: string;
  @IsOptional() @IsString() @MaxLength(100) familyGroup?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @IsOptional() @IsEnum(GuestType) guestType?: GuestType;
  /** null tira o convidado da mesa. */
  @IsOptional() @IsString() tableId?: string | null;
}

export class CsvGuestRowDto {
  @IsOptional() @IsString() @MaxLength(100) firstName?: string;
  @IsOptional() @IsString() @MaxLength(100) nome?: string;
  @IsOptional() @IsString() @MaxLength(100) lastName?: string;
  @IsOptional() @IsString() @MaxLength(100) sobrenome?: string;
  @IsOptional() @IsString() @MaxLength(200) email?: string;
  @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @IsOptional() @IsString() @MaxLength(40) telefone?: string;
  @IsOptional() @IsString() @MaxLength(100) familyGroup?: string;
  @IsOptional() @IsString() @MaxLength(100) familia?: string;
  @IsOptional() @IsEnum(GuestType) guestType?: GuestType;
}

export class ImportGuestsDto {
  @IsString() @IsNotEmpty() weddingId: string;

  @IsArray()
  @ArrayMaxSize(2000)
  @ValidateNested({ each: true })
  @Type(() => CsvGuestRowDto)
  data: CsvGuestRowDto[];
}
