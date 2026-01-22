import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import * as fs from 'fs';
import * as path from 'path';

async function bootstrap() {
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
    console.log('🔐 HTTPS habilitado');
  } else if (httpsEnabled) {
    console.log('⚠️  HTTPS solicitado mas certificados não encontrados');
    console.log('   Execute: ./setup-https.sh');
    console.log('   Iniciando em HTTP...\n');
  }

  const app = await NestFactory.create(AppModule, {
    httpsOptions,
  });

  // CORS - aceitar tanto HTTP quanto HTTPS do frontend
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  const frontendUrlHttps = frontendUrl.replace('http://', 'https://');
  
  app.enableCors({
    origin: [frontendUrl, frontendUrlHttps, /https?:\/\/.*:3000$/],
    credentials: true,
  });

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Swagger documentation
  const config = new DocumentBuilder()
    .setTitle('Te Convidei API')
    .setDescription('API completa para gestão de casamentos')
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('auth', 'Autenticação e usuários')
    .addTag('weddings', 'Gestão de casamentos')
    .addTag('guests', 'Gestão de convidados')
    .addTag('invitations', 'Convites digitais')
    .addTag('seating', 'Planejamento de mesas')
    .addTag('budget', 'Controle de orçamento')
    .addTag('gifts', 'Lista de presentes')
    .addTag('gallery', 'Galeria de fotos')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);

  const port = process.env.PORT || 3001;
  await app.listen(port, '0.0.0.0');
  
  const protocol = httpsOptions ? 'https' : 'http';
  console.log('');
  console.log(`✅ Backend rodando em ${protocol.toUpperCase()}!`);
  console.log('');
  console.log(`   🌐 Local:   ${protocol}://localhost:${port}`);
  console.log(`   📱 Rede:    ${protocol}://[SEU-IP]:${port}`);
  console.log(`   📚 Swagger: ${protocol}://localhost:${port}/api`);
  console.log('');
}

bootstrap();

