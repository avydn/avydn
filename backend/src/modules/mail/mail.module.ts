import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MAILER, type Mailer } from './domain/mailer';
import { ConsoleMailer } from './infrastructure/console.mailer';
import { SmtpMailer } from './infrastructure/smtp.mailer';
import { InMemoryMailer } from './testing/in-memory.mailer';

@Module({
  providers: [
    {
      provide: MAILER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Mailer => {
        const nodeEnv = config.get<string>('app.nodeEnv') ?? 'development';
        if (nodeEnv === 'test') {
          return new InMemoryMailer();
        }

        const driver = config.get<string>('app.mail.driver') ?? 'console';
        const host = config.get<string>('app.mail.host') ?? '';
        if (driver === 'smtp' && host.length > 0) {
          return new SmtpMailer({
            host,
            port: config.get<number>('app.mail.port') ?? 587,
            user: config.get<string>('app.mail.user') ?? '',
            password: config.get<string>('app.mail.password') ?? '',
            secure: config.get<boolean>('app.mail.secure') ?? false,
            from:
              config.get<string>('app.mail.from') ??
              'Novis <noreply@novis.app>',
            tlsServername: config.get<string>('app.mail.tlsServername') ?? '',
            connectionTimeoutMs: config.get<number>(
              'app.mail.connectionTimeoutMs',
            ),
            greetingTimeoutMs: config.get<number>('app.mail.greetingTimeoutMs'),
            socketTimeoutMs: config.get<number>('app.mail.socketTimeoutMs'),
          });
        }

        if (nodeEnv === 'production' && host.length === 0) {
          throw new Error(
            'MAIL_HOST is required when MAIL_DRIVER=smtp in production',
          );
        }

        return new ConsoleMailer();
      },
    },
  ],
  exports: [MAILER],
})
export class MailModule {}
