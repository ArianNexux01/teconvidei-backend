import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';

@ApiTags('debug')
@Controller('debug/invitations')
export class InvitationDebugController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('wedding/:weddingId/template')
  async checkWeddingTemplate(@Param('weddingId') weddingId: string) {
    const wedding = await this.prisma.wedding.findUnique({
      where: { id: weddingId },
      select: {
        id: true,
        coupleName1: true,
        coupleName2: true,
        invitationTemplate: true,
        templateTheme: true,
      },
    });

    console.log('🔍 Debug - Wedding Template:');
    console.log(JSON.stringify(wedding, null, 2));

    return {
      wedding,
      hasInvitationTemplate: !!wedding?.invitationTemplate,
      templateValue: wedding?.invitationTemplate || 'NOT SET',
    };
  }

  @Get('wedding/user/:userId')
  async checkUserWeddingTemplate(@Param('userId') userId: string) {
    const weddings = await this.prisma.wedding.findMany({
      where: { ownerId: userId },
      select: {
        id: true,
        coupleName1: true,
        coupleName2: true,
        invitationTemplate: true,
      },
    });

    return {
      count: weddings.length,
      weddings,
    };
  }
}

