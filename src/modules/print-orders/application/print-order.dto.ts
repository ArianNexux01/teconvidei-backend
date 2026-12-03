import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const digitsOnly = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/[\s-]/g, '') : value);

export class CreatePrintOrderDto {
  @IsString() @IsNotEmpty() weddingId: string;

  /** Um convite impresso por convidado. */
  @IsArray()
  @ArrayMinSize(1, { message: 'Escolha pelo menos um convidado' })
  @ArrayMaxSize(2000)
  @ArrayUnique()
  @IsString({ each: true })
  guestIds: string[];

  @IsIn(['DELIVERY', 'PICKUP']) deliveryMethod: 'DELIVERY' | 'PICKUP';

  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(120) recipientName: string;

  @Transform(digitsOnly)
  @Matches(/^\+?\d{9,15}$/, { message: 'Telefone de contacto inválido' })
  recipientPhone: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(300) deliveryAddress?: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(500) notes?: string;
}

export class PrintOrderCheckoutDto {
  /** GPO = Multicaixa Express; REF = Referência Multicaixa. */
  @IsIn(['GPO', 'REF']) method: 'GPO' | 'REF';

  @Matches(/^\d{9}$/, { message: 'phone deve ter 9 dígitos' }) phone: string;
}

export const ADMIN_PRINT_STATUSES = ['IN_PRODUCTION', 'READY', 'DELIVERED', 'CANCELLED'] as const;

export class UpdatePrintOrderStatusDto {
  @IsIn(ADMIN_PRINT_STATUSES) status: (typeof ADMIN_PRINT_STATUSES)[number];

  @IsOptional() @Transform(trim) @IsString() @MaxLength(500) adminNote?: string;
}
