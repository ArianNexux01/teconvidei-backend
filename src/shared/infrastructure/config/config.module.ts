import { Module, Global } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';

const REQUIRED_VARS = ['DATABASE_URL', 'JWT_SECRET', 'JWT_REFRESH_SECRET'];

/**
 * Valida o ambiente no arranque: falha cedo e com mensagem clara em vez de
 * arrancar com segredos em falta (o que desativaria a validação dos JWT).
 */
export function validateEnv(config: Record<string, unknown>) {
  const missing = REQUIRED_VARS.filter((name) => !config[name]);
  if (missing.length > 0) {
    throw new Error(`Variáveis de ambiente em falta: ${missing.join(', ')}. Veja .env.example.`);
  }

  if (config.NODE_ENV === 'production') {
    for (const name of ['JWT_SECRET', 'JWT_REFRESH_SECRET']) {
      if (String(config[name]).length < 32) {
        throw new Error(`${name} deve ter pelo menos 32 caracteres em produção.`);
      }
    }
    if (config.JWT_SECRET === config.JWT_REFRESH_SECRET) {
      throw new Error('JWT_SECRET e JWT_REFRESH_SECRET têm de ser diferentes.');
    }
  }

  return {
    ...config,
    // Aceita os nomes antigos documentados (JWT_EXPIRES_IN) e define valores por omissão
    JWT_EXPIRATION: config.JWT_EXPIRATION || config.JWT_EXPIRES_IN || '15m',
    JWT_REFRESH_EXPIRATION: config.JWT_REFRESH_EXPIRATION || config.JWT_REFRESH_EXPIRES_IN || '7d',
  };
}

@Global()
@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      validate: validateEnv,
    }),
  ],
  exports: [NestConfigModule],
})
export class ConfigModule {}
