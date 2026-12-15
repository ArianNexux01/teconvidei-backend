import { Module } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { SiteContactsController } from './interfaces/site-contacts.controller';
import { SiteContactsService } from './application/site-contacts.service';

@Module({
  controllers: [SiteContactsController],
  providers: [SiteContactsService, PrismaService],
})
export class SiteSettingsModule {}
