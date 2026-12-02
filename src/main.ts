import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import * as fs from 'fs';
import * as path from 'path';
import { uploadDir } from './modules/gallery/application/services/media-storage.service';

async function bootstrap() {
  const isProduction = process.env.NODE_ENV === 'production';

  // Verificar se deve usar HTTPS
  const httpsEnabled = process.env.HTTPS_ENABLED === 'true';
  const certPath = path.join(__dirname, '../../../certs/cert.pem');
  const keyPath = path.join(__dirname, '../../../certs/key.pem');

  let httpsOptions;
  if (httpsEnabled && fs.existsSync(certPath) && fs.existsSync(keyPath)) {
    httpsOptions = {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath),
    };
    console.log('HTTPS habilitado');
  } else if (httpsEnabled) {
    console.log('HTTPS solicitado mas certificados não encontrados. Iniciando em HTTP...');
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    httpsOptions,
    // O webhook de pagamentos valida a assinatura sobre o corpo cru
    rawBody: true,
  });

  // Em produção há um proxy (Caddy) à frente: sem isto, o limite de pedidos vê todos com o mesmo IP
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);

  app.use(helmet());

  // Fotos da galeria. Os nomes dos ficheiros são aleatórios (128 bits) e o conteúdo é sempre
  // reprocessado em JPEG. O helmet marca os recursos como "same-origin"; as imagens têm de poder
  // ser mostradas pelo frontend, que está noutra origem.
  app.useStaticAssets(uploadDir(), {
    prefix: '/media',
    index: false,
    maxAge: '7d',
    setHeaders: (res) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  });

  // CORS: FRONTEND_URL e, opcionalmente, CORS_ORIGINS (lista separada por vírgulas).
  // Fora de produção, aceita também qualquer host na porta 3000 (testes na rede local).
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  const extraOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const allowedOrigins: Array<string | RegExp> = [
    frontendUrl,
    frontendUrl.replace('http://', 'https://'),
    ...extraOrigins,
  ];
  if (!isProduction) {
    allowedOrigins.push(/^https?:\/\/[^/]+:3000$/);
  }

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  // Global validation pipe: campos fora dos DTOs são removidos (impede mass assignment)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  // Swagger documentation (desligado em produção)
  if (!isProduction) {
    const config = new DocumentBuilder()
      .setTitle('Te Convidei API')
      .setDescription('API completa para gestão de casamentos')
      .setVersion('1.0')
      .addBearerAuth()
      .addTag('auth', 'Autenticação e usuários')
      .addTag('weddings', 'Gestão de casamentos')
      .addTag('guests', 'Gestão de convidados')
      .addTag('invitations', 'Convites digitais')
      .addTag('rsvp', 'Resposta dos convidados')
      .addTag('seating', 'Planejamento de mesas')
      .addTag('budget', 'Controle de orçamento')
      .addTag('gifts', 'Lista de presentes')
      .addTag('gallery', 'Galeria de fotos')
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api', app, document);
  }

  const port = process.env.PORT || 3001;
  await app.listen(port, '0.0.0.0');

  const protocol = httpsOptions ? 'https' : 'http';
  console.log(`Backend a correr em ${protocol}://localhost:${port}`);
  if (!isProduction) {
    console.log(`Swagger: ${protocol}://localhost:${port}/api`);
  }
}

bootstrap();
