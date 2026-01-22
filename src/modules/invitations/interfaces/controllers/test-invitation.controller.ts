import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';

@ApiTags('test')
@Controller('test')
export class TestInvitationController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get('invitation-token')
  @ApiOperation({ summary: 'Obter token de convite válido para testes (DEV ONLY)' })
  async getTestInvitationToken() {
    // Buscar um convidado qualquer com token
    const guest = await this.prisma.guest.findFirst({
      where: {
        invitationToken: {
          not: null,
        },
      },
      include: {
        wedding: true,
      },
    });

    if (!guest) {
      return {
        error: 'Nenhum convidado com token encontrado',
        message: 'Execute: cd apps/backend && npx ts-node scripts/create-test-guests.ts',
        token: null,
        url: null,
      };
    }

    const url = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/validate-invite/${guest.invitationToken}`;

    return {
      token: guest.invitationToken,
      url,
      guest: {
        name: `${guest.firstName} ${guest.lastName}`,
        email: guest.email,
      },
      wedding: {
        couple: `${guest.wedding.coupleName1} & ${guest.wedding.coupleName2}`,
        date: guest.wedding.weddingDate,
      },
    };
  }
}

