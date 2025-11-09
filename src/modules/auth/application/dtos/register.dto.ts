import { IsEmail, IsString, MinLength, IsEnum, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterDto {
  @ApiProperty({ example: 'casal@exemplo.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'senha123', minLength: 6 })
  @IsString()
  @MinLength(6)
  password: string;

  @ApiProperty({ example: 'COUPLE_ADMIN', required: false })
  @IsEnum(['COUPLE_ADMIN', 'COUPLE_PARTNER', 'VENDOR'])
  @IsOptional()
  role?: string;
}

