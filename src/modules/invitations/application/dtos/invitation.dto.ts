import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { InvitationType, RSVPStatus } from '@prisma/client';

export class CreateInvitationDto {
  @IsString() @IsNotEmpty() weddingId: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsString({ each: true }) guestIds: string[];
  @IsOptional() @IsEnum(InvitationType) type?: InvitationType;
}

export class RsvpDto {
  @IsEnum(RSVPStatus) rsvpStatus: RSVPStatus;
  @IsOptional() @IsBoolean() plusOne?: boolean;
  @IsOptional() @IsString() @MaxLength(200) plusOneName?: string;
  @IsOptional() @IsBoolean() attendingCeremony?: boolean;
  @IsOptional() @IsBoolean() attendingReception?: boolean;
  @IsOptional() @IsString() @MaxLength(500) dietaryRestrictions?: string;
  @IsOptional() @IsString() @MaxLength(500) allergies?: string;
}
