import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { MAILER, type Mailer } from './domain/mailer';
import { ConsoleMailer } from './infrastructure/console.mailer';
import { SmtpMailer } from './infrastructure/smtp.mailer';
import { MailModule } from './mail.module';
import { InMemoryMailer } from './testing/in-memory.mailer';

async function resolveMailer(
  nodeEnv: string,
  mail: Record<string, unknown>,
): Promise<Mailer> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        ignoreEnvVars: true,
        load: [() => ({ app: { nodeEnv, mail } })],
      }),
      MailModule,
    ],
  }).compile();
  return moduleRef.get<Mailer>(MAILER);
}

describe('MailModule driver selection (TASK 1)', () => {
  it('uses InMemoryMailer in test env', async () => {
    const mailer = await resolveMailer('test', {
      driver: 'smtp',
      host: 'smtp.example.com',
    });
    expect(mailer).toBeInstanceOf(InMemoryMailer);
  });

  it('uses ConsoleMailer in development without smtp host', async () => {
    const mailer = await resolveMailer('development', {
      driver: 'console',
      host: '',
    });
    expect(mailer).toBeInstanceOf(ConsoleMailer);
  });

  it('falls back to ConsoleMailer in development when driver=smtp but host is missing', async () => {
    const mailer = await resolveMailer('development', {
      driver: 'smtp',
      host: '',
    });
    expect(mailer).toBeInstanceOf(ConsoleMailer);
  });

  it('uses SmtpMailer when driver=smtp and host is set', async () => {
    const mailer = await resolveMailer('production', {
      driver: 'smtp',
      host: 'smtp.example.com',
      port: 587,
      user: 'user',
      password: 'pass',
      secure: false,
      from: 'Novis <noreply@novis.app>',
    });
    expect(mailer).toBeInstanceOf(SmtpMailer);
  });

  it('throws in production when driver=smtp and host is missing', async () => {
    await expect(
      resolveMailer('production', { driver: 'smtp', host: '' }),
    ).rejects.toThrow(/MAIL_HOST is required/);
  });

  it('forwards MAIL_TLS_SERVERNAME to SmtpMailer for CDN-proxied mail hosts', async () => {
    const mailer = await resolveMailer('production', {
      driver: 'smtp',
      host: '185.106.201.62',
      port: 587,
      user: 'user',
      password: 'pass',
      secure: false,
      from: 'Novis <noreply@novis.app>',
      tlsServername: 'mail.example.ir',
    });
    expect(mailer).toBeInstanceOf(SmtpMailer);
    expect(
      (mailer as unknown as { options: { tlsServername?: string } }).options
        .tlsServername,
    ).toBe('mail.example.ir');
  });

  it('throws in production when host is missing regardless of driver', async () => {
    await expect(
      resolveMailer('production', { driver: 'console', host: '' }),
    ).rejects.toThrow(/MAIL_HOST is required/);
  });
});
