import { Controller, Post, Get, Body, Param, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { VendorMessageService, SendMessageDto } from '../../application/services/vendor-message.service';
import { CurrentUser, CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';

@ApiTags('vendor-messages')
@Controller('vendor-messages')
export class VendorMessageController {
  constructor(private readonly messageService: VendorMessageService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Send message in contract chat' })
  @ApiResponse({ status: 201, description: 'Message sent successfully' })
  async sendMessage(
    @Body() dto: SendMessageDto,
    @CurrentUser() user: CurrentUserData,
  ) {
    // Get user's name from email (simplified - could be from a profile)
    const userName = user.email ? user.email.split('@')[0] : user.phone ?? 'Utilizador';
    return this.messageService.sendMessage(dto, user.userId, userName);
  }

  @Get('contract/:contractId')
  @ApiOperation({ summary: 'Get all messages for a contract' })
  @ApiResponse({ status: 200, description: 'Messages retrieved successfully' })
  async getContractMessages(
    @Param('contractId') contractId: string,
    @CurrentUser() user: CurrentUserData,
  ) {
    return this.messageService.getContractMessages(contractId, user.userId);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Get count of unread messages' })
  @ApiResponse({ status: 200, description: 'Count retrieved successfully' })
  async getUnreadCount(@CurrentUser() user: CurrentUserData) {
    return this.messageService.getUnreadMessagesCount(user.userId);
  }
}

