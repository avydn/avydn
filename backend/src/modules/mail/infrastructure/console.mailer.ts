import { Logger } from '@nestjs/common';
import type { MailMessage, Mailer } from '../domain/mailer';

export class ConsoleMailer implements Mailer {
  private readonly logger = new Logger(ConsoleMailer.name);

  send(message: MailMessage): Promise<void> {
    this.logger.log({
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
    return Promise.resolve();
  }
}
