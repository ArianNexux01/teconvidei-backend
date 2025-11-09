import { Module } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { VendorProfileController } from './interfaces/controllers/vendor-profile.controller';
import { VendorContractController } from './interfaces/controllers/vendor-contract.controller';
import { VendorMessageController } from './interfaces/controllers/vendor-message.controller';
import { VendorProfileService } from './application/services/vendor-profile.service';
import { VendorContractService } from './application/services/vendor-contract.service';
import { VendorMessageService } from './application/services/vendor-message.service';

@Module({
  controllers: [VendorProfileController, VendorContractController, VendorMessageController],
  providers: [VendorProfileService, VendorContractService, VendorMessageService, PrismaService],
  exports: [VendorProfileService, VendorContractService, VendorMessageService],
})
export class VendorModule {}

