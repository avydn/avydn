import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { isSwaggerEnabled } from './common/config/swagger-policy';
import { initErrorReporting } from './common/logging/error-report';

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: false, trustProxy: true }),
    { bufferLogs: true },
  );

  const configService = app.get(ConfigService);
  const logger = app.get(Logger);
  app.useLogger(logger);

  const apiPrefix = configService.getOrThrow<string>('app.apiPrefix');
  const corsOrigin = configService.getOrThrow<string>('app.corsOrigin');
  const port = configService.getOrThrow<number>('app.port');
  const nodeEnv = configService.getOrThrow<string>('app.nodeEnv');

  initErrorReporting({
    dsn: configService.get<string>('app.sentry.dsn') ?? '',
    environment: configService.get<string>('app.sentry.environment') ?? nodeEnv,
  });

  app.enableCors({
    origin: corsOrigin
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Accept',
      'Origin',
      'X-Requested-With',
    ],
  });

  // Shared with the e2e harness (#140). `shutdownHooks` (and `useProcessExit`
  // for a 0 exit instead of Nest re-killing itself with the signal, exit 143)
  // is server-only; pair it with the api services' `stop_grace_period: 15s`.
  await configureApp(app, { shutdownHooks: true });

  // Swagger stays a dev/test aid only; never exposed in production (issue #3).
  if (isSwaggerEnabled(nodeEnv)) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Novis API')
      .setDescription('Edu Smart / Novis modular monolith API (Scope 1)')
      .setVersion('0.1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document);
  }

  await app.listen(port, '0.0.0.0');
  logger.log(
    `Novis API listening on http://localhost:${port}/${apiPrefix} (${nodeEnv})`,
  );
  if (isSwaggerEnabled(nodeEnv)) {
    logger.log(`Swagger docs at http://localhost:${port}/docs`);
  }
}

void bootstrap();
