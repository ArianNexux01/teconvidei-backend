import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';
import { RolesGuard } from '@modules/auth/infrastructure/guards/roles.guard';
import { Roles } from '@modules/auth/infrastructure/decorators/roles.decorator';
import { SiteContactsService } from '../application/site-contacts.service';

/** Campos vazios apagam o contacto (deixa de aparecer no site). */
export class UpdateSiteContactsDto {
  @IsOptional() @IsString() @MaxLength(30) whatsapp?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @ValidateIf((_, value) => typeof value === 'string' && value.trim() !== '') @IsEmail({}, { message: 'Email inválido.' }) @MaxLength(120) email?: string;
  @IsOptional() @IsString() @MaxLength(300) facebookUrl?: string;
  @IsOptional() @IsString() @MaxLength(80) facebookName?: string;
  /** Link do perfil ou só o nome (@convideite). */
  @IsOptional() @IsString() @MaxLength(300) instagram?: string;
}

@ApiTags('site')
@Controller()
export class SiteContactsController {
  constructor(private readonly contacts: SiteContactsService) {}

  @Public()
  @Get('site/contacts')
  @ApiOperation({ summary: 'Contactos oficiais mostrados no site' })
  getPublic() {
    return this.contacts.get();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  @Put('admin/site/contacts')
  @ApiOperation({ summary: 'Alterar os contactos do site (só administradores)' })
  update(@Body() dto: UpdateSiteContactsDto) {
    return this.contacts.update(dto);
  }
}
