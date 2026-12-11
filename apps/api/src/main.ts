import { NestFactory } from '@nestjs/core';
import * as express from 'express';
import { join } from 'path';

import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const allowedOrigins = [
    process.env.WEB_URL,
    process.env.FRONTEND_URL,
    process.env.GESTION_URL,
    process.env.ADMIN_URL,
    process.env.STUDENT_APP_URL,
    'http://localhost:3005',
    'http://localhost:3001',
    'http://localhost:3003',
    'http://localhost:3002',
  ]
    .filter((origin): origin is string => Boolean(origin))
    .map((origin) => new URL(origin).origin);

  app.enableCors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  app.use('/uploads', express.static(join(process.cwd(), 'uploads')));

  await app.listen(process.env.PORT || 3000, '0.0.0.0');
}

void bootstrap().catch((error: unknown) => {
  console.error('Error al iniciar la API:', error);
  process.exitCode = 1;
});
