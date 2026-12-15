import { Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import type { MailMessage, Mailer } from '../domain/mailer';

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
