import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  /** Email ou número de telefone. */
  @ApiProperty({ example: 'casal@exemplo.com ou +244923456789', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(254)
  identifier?: string;

  /** Mantido para clientes antigos: equivale a "identifier". */
  @ApiProperty({ example: 'casal@exemplo.com', required: false })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ example: 'senha123' })
  @IsString()
  password: string;
}
