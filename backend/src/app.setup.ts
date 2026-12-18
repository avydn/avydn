import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { registerMultipart } from './common/http/register-multipart';

export interface ConfigureAppOptions {
  /**
   * Register SIGTERM/SIGINT graceful-shutdown hooks. Server boots only:
   * `useProcessExit` makes the drained process exit 0 instead of Nest
   * re-killing itself with the signal (exit 143) (#25). The e2e harness
   * deliberately leaves this off.
   */
  shutdownHooks?: boolean;
}

/**
 * Shared HTTP bootstrap configuration for `main.ts` and the e2e harness
 * (#140): global prefix, whitelisting validation pipe and multipart
 * registration live here exactly once, so an e2e run exercises the same
 * request pipeline as production and cannot silently drift from it.
 *
 * Adapter-level options (`trustProxy`), CORS, Swagger and error reporting
 * stay in `main.ts`; nothing here opens a port.
 */
export async function configureApp(
  app: NestFastifyApplication,
  options: ConfigureAppOptions = {},
): Promise<void> {
  if (options.shutdownHooks) {
    app.enableShutdownHooks(['SIGTERM', 'SIGINT'], { useProcessExit: true });
  }

  const configService = app.get(ConfigService);
  const apiPrefix = configService.getOrThrow<string>('app.apiPrefix');

  app.setGlobalPrefix(apiPrefix, {
    exclude: ['health', 'ready'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  await registerMultipart(app);
}
