import { Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import type { MailMessage, Mailer } from '../domain/mailer';

// Bounded SMTP waits (#123). nodemailer defaults: 2 min connect, 30 s
// greeting, 10 min socket inactivity - a hung mail server pins the request.
export const DEFAULT_SMTP_CONNECTION_TIMEOUT_MS = 10_000;
export const DEFAULT_SMTP_GREETING_TIMEOUT_MS = 10_000;
export const DEFAULT_SMTP_SOCKET_TIMEOUT_MS = 60_000;

export type SmtpMailerOptions = {
  host: string;
  port: number;
  user: string;
  password: string;
  secure: boolean;
  from: string;
  /**
   * TLS SNI name when `host` is a bare IP (mail host fronted by a CDN proxy).
   * Certificate validation stays on; only the presented name changes.
   */
  tlsServername?: string;
  connectionTimeoutMs?: number;
  greetingTimeoutMs?: number;
  socketTimeoutMs?: number;
};

export class SmtpMailer implements Mailer {
  private readonly logger = new Logger(SmtpMailer.name);
  private readonly transporter: nodemailer.Transporter;

  constructor(private readonly options: SmtpMailerOptions) {
    const tlsServername = options.tlsServername?.trim() ?? '';
    this.transporter = nodemailer.createTransport({
      host: options.host,
      port: options.port,
      secure: options.secure,
      auth:
        options.user.length > 0
          ? { user: options.user, pass: options.password }
          : undefined,
      ...(tlsServername.length > 0
        ? { tls: { servername: tlsServername } }
        : {}),
      connectionTimeout:
        options.connectionTimeoutMs ?? DEFAULT_SMTP_CONNECTION_TIMEOUT_MS,
      greetingTimeout:
        options.greetingTimeoutMs ?? DEFAULT_SMTP_GREETING_TIMEOUT_MS,
      socketTimeout: options.socketTimeoutMs ?? DEFAULT_SMTP_SOCKET_TIMEOUT_MS,
    });
  }

  async send(message: MailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: this.options.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    this.logger.log({ to: message.to, subject: message.subject });
  }
}
