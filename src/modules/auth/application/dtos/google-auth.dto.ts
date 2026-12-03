import { IsNotEmpty, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { CreateWeddingDto } from '@modules/weddings/application/dtos/wedding.dto';

export class GoogleAuthDto {
  /** ID token (JWT) devolvido pelo Google Identity Services no browser. */
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  credential: string;

  /** Evento configurado antes do registo. Sem ele, uma conta nova não é criada. */
  @ApiProperty({ type: CreateWeddingDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateWeddingDto)
  wedding?: CreateWeddingDto;
}
