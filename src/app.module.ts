import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ConfigModule } from '@shared/infrastructure/config/config.module';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AuthModule } from '@modules/auth/auth.module';
import { WeddingModule } from '@modules/weddings/wedding.module';
import { GuestModule } from '@modules/guests/guest.module';
import { InvitationModule } from '@modules/invitations/invitation.module';
import { SeatingModule } from '@modules/seating/seating.module';
import { BudgetModule } from '@modules/budget/budget.module';
import { GiftModule } from '@modules/gifts/gift.module';
import { GalleryModule } from '@modules/gallery/gallery.module';
import { VendorModule } from '@modules/vendors/vendor.module';
import { TemplateModule } from '@modules/admin/templates/template.module';
import { JwtAuthGuard } from '@modules/auth/infrastructure/guards/jwt-auth.guard';
import { Reflector } from '@nestjs/core';

@Module({
  imports: [
    ConfigModule,
    ThrottlerModule.forRoot([{
      ttl: 60000,
      limit: 100,
    }]),
    AuthModule,
    WeddingModule,
    GuestModule,
    InvitationModule,
    SeatingModule,
    BudgetModule,
    GiftModule,
    GalleryModule,
    VendorModule,
    TemplateModule,
  ],
  providers: [
    PrismaService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    Reflector,
  ],
})
export class AppModule {}

