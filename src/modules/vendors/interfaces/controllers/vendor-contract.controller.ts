import { Controller, Post, Get, Patch, Body, Param, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { VendorContractService, CreateContractDto, RespondToContractDto } from '../../application/services/vendor-contract.service';
import { CurrentUser, CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';

@ApiTags('vendor-contracts')
@Controller('vendor-contracts')
export class VendorContractController {
  constructor(private readonly contractService: VendorContractService) {}

  @Post()
  @ApiOperation({ summary: 'Create contract proposal (Couple)' })
  @ApiResponse({ status: 201, description: 'Contract created successfully' })
  async createContract(
    @Body() dto: CreateContractDto,
    @CurrentUser() user: CurrentUserData,
  ) {
    return this.contractService.createContract(dto, user.userId);
  }

  @Get('vendor/my-contracts')
  @ApiOperation({ summary: 'Get all contracts for logged vendor' })
  @ApiResponse({ status: 200, description: 'Contracts retrieved successfully' })
  async getMyContracts(@CurrentUser() user: CurrentUserData) {
    return this.contractService.getVendorContracts(user.userId);
  }

  @Get('wedding/:weddingId')
  @ApiOperation({ summary: 'Get all contracts for a wedding (Couple)' })
  @ApiResponse({ status: 200, description: 'Contracts retrieved successfully' })
  async getWeddingContracts(
    @Param('weddingId') weddingId: string,
    @CurrentUser() user: CurrentUserData,
  ) {
    return this.contractService.getWeddingContracts(weddingId, user.userId);
  }

  @Get(':contractId')
  @ApiOperation({ summary: 'Get contract details' })
  @ApiResponse({ status: 200, description: 'Contract retrieved successfully' })
  async getContract(
    @Param('contractId') contractId: string,
    @CurrentUser() user: CurrentUserData,
  ) {
    return this.contractService.getContractById(contractId, user.userId);
  }

  @Patch(':contractId/respond')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Respond to contract (Vendor: accept or reject)' })
  @ApiResponse({ status: 200, description: 'Contract response saved successfully' })
  async respondToContract(
    @Param('contractId') contractId: string,
    @Body() dto: RespondToContractDto,
    @CurrentUser() user: CurrentUserData,
  ) {
    return this.contractService.respondToContract(contractId, dto, user.userId);
  }
}

