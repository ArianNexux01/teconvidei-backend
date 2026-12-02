import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/** Corpo (campos de texto) do envio de fotos pela página pública; os ficheiros vão no multipart. */
export class GuestPhotoUploadDto {
  /** Código curto do convite do convidado (K7M-29X), o mesmo que recebeu por email e SMS. */
  @IsString() @IsNotEmpty() @MaxLength(20) code: string;
  @IsOptional() @IsString() @MaxLength(300) caption?: string;
}
