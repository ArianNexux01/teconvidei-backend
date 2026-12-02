import { IsIn, IsNotEmpty, IsString, Matches } from 'class-validator';

export class CheckoutDto {
  @IsString() @IsNotEmpty() weddingId: string;
  @IsString() @IsNotEmpty() planCode: string;

  /** GPO = Multicaixa Express (pedido no telemóvel); REF = Referência Multicaixa. */
  @IsIn(['GPO', 'REF']) method: 'GPO' | 'REF';

  /** Telemóvel de quem paga, 9 dígitos (ex: 923456789). */
  @Matches(/^\d{9}$/, { message: 'phone deve ter 9 dígitos' }) phone: string;
}
