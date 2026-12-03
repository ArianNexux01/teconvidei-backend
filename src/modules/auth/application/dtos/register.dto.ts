import { IsEmail, IsString, MinLength, MaxLength, IsEnum, IsOptional, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { CreateWeddingDto } from '@modules/weddings/application/dtos/wedding.dto';

/**
 * Registo com email, telefone ou ambos (pelo menos um, validado no serviço).
 * O evento configurado antes do registo vem em "wedding" e é criado com a conta.
 */
export class RegisterDto {
  @ApiProperty({ example: 'casal@exemplo.com', required: false })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ example: '+244923456789', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiProperty({ example: 'senha123', minLength: 6 })
  @IsString()
  @MinLength(6)
  @MaxLength(128)
  password: string;

  @ApiProperty({ example: 'Maria Silva', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @ApiProperty({ example: 'COUPLE_ADMIN', required: false })
  @IsEnum(['COUPLE_ADMIN', 'COUPLE_PARTNER', 'VENDOR'])
  @IsOptional()
  role?: string;

  @ApiProperty({ type: CreateWeddingDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateWeddingDto)
  wedding?: CreateWeddingDto;
}
