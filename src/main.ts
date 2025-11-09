// Register tsconfig paths for runtime resolution
import * as tsConfigPaths from 'tsconfig-paths';
import * as path from 'path';

const baseUrl = path.resolve(__dirname, '..');
tsConfigPaths.register({
  baseUrl,
  paths: {
    '@shared/*': ['src/shared/*'],
    '@modules/*': ['src/modules/*'],
    '@jobs/*': ['src/jobs/*'],
  },
});

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { ExpressAdapter } from '@nestjs/platform-express';
import express, { Request, Response } from 'express';

// Create Express instance
const expressApp = express();
let cachedApp;

async function createNestApp() {
  if (cachedApp) {
    return cachedApp;
  }

  const app = await NestFactory.create(
    AppModule,
    new ExpressAdapter(expressApp),
  );

  // CORS
  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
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
    .setTitle('Casamento.App API')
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

  await app.init();

  // Cache the app instance for subsequent requests
  cachedApp = app;
  
  return app;
}

// Export handler for Vercel serverless functions
export default async (req: Request, res: Response) => {
  await createNestApp();
  expressApp(req, res);
};

// For local development (optional)
if (require.main === module) {
  async function bootstrap() {
    const app = await NestFactory.create(AppModule);

    app.enableCors({
      origin: process.env.FRONTEND_URL || 'http://localhost:3000',
      credentials: true,
    });

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    const config = new DocumentBuilder()
      .setTitle('Casamento.App API')
      .setDescription('API completa para gestão de casamentos')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api', app, document);

    const port = process.env.PORT || 3001;
    await app.listen(port);
    
    console.log(`🚀 Casamento.App API running on: http://localhost:${port}`);
    console.log(`📚 Swagger docs available at: http://localhost:${port}/api`);
  }
  
  bootstrap();
}

