import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';

export interface GoogleIdentity {
  googleId: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

/**
 * Valida o ID token do Google Identity Services: assinatura, emissor, validade
 * e audiência (tem de ser o nosso GOOGLE_CLIENT_ID).
 */
@Injectable()
export class GoogleTokenVerifier {
  private readonly client = new OAuth2Client();

  constructor(private readonly config: ConfigService) {}

  async verify(credential: string): Promise<GoogleIdentity> {
    const audience = this.config.get<string>('GOOGLE_CLIENT_ID');
    if (!audience) {
      throw new ServiceUnavailableException('O login com Google não está configurado.');
    }

    let payload;
    try {
      const ticket = await this.client.verifyIdToken({ idToken: credential, audience });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('Não foi possível validar a conta Google.');
    }

    if (!payload?.sub || !payload.email) {
      throw new UnauthorizedException('A conta Google não devolveu um email.');
    }

    return {
      googleId: payload.sub,
      email: payload.email,
      emailVerified: payload.email_verified === true,
      name: payload.name,
    };
  }
}
