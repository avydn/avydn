import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import configuration from './common/config/configuration';
import { validateEnv } from './common/config/env.validation';
import { resolvePinoTransport } from './common/logging/pino-transport';
import {
  DEFAULT_RATE_LIMIT,
  RATE_LIMIT_MESSAGE,
} from './common/http/rate-limit';
import { ThrottlerBehindProxyGuard } from './common/http/throttler-behind-proxy.guard';
import { ThrottlerExceptionFilter } from './common/http/throttler-exception.filter';
import { AccessDeniedExceptionFilter } from './common/http/access-denied.filter';
import { ReportErrorExceptionFilter } from './common/http/report-error.filter';
import { ShutdownModule } from './common/lifecycle/shutdown.module';
import { HealthModule } from './modules/health/health.module';
import { MailModule } from './modules/mail/mail.module';
import { IdentityModule } from './modules/identity/identity.module';
import { ProfileModule } from './modules/profile/profile.module';
import { AiTutorModule } from './modules/ai-tutor/ai-tutor.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { BillingModule } from './modules/billing/billing.module';
import { MediaModule } from './modules/media/media.module';
import { PrismaModule } from './prisma/prisma.module';
import { WorkspaceModule } from './modules/workspace/workspace.module';
import { ExamModule } from './modules/exam/exam.module';
import { KnowledgeModule } from './modules/knowledge/knowledge.module';
import { MessagingModule } from './modules/messaging/messaging.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [configuration],
      validate: validateEnv,
    }),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('app.jwt.accessSecret'),
      }),
    }),
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? 'info',
        transport: resolvePinoTransport(),
        autoLogging: true,
        redact: ['req.headers.authorization', 'req.headers.cookie'],
      },
    }),
    ThrottlerModule.forRoot({
      errorMessage: RATE_LIMIT_MESSAGE,
      throttlers: [
        {
          name: 'default',
          ttl: DEFAULT_RATE_LIMIT.ttl,
          limit: DEFAULT_RATE_LIMIT.limit,
        },
      ],
    }),
    ShutdownModule,
    PrismaModule,
    HealthModule,
    MailModule,
    IdentityModule,
    ProfileModule,
    MediaModule,
    BillingModule,
    AiTutorModule,
    AnalyticsModule,
    WorkspaceModule,
    ExamModule,
    KnowledgeModule,
    MessagingModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerBehindProxyGuard,
    },
    // Global filters run in reverse registration order: register the
    // catch-all reporter first so it runs last, after the 429/403 filters.
    {
      provide: APP_FILTER,
      useClass: ReportErrorExceptionFilter,
    },
    {
      provide: APP_FILTER,
      useClass: ThrottlerExceptionFilter,
    },
    {
      provide: APP_FILTER,
      useClass: AccessDeniedExceptionFilter,
    },
  ],
})
export class AppModule {}
