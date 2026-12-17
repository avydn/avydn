import { Logger } from '@nestjs/common';
import type { MailMessage, Mailer } from '../domain/mailer';

/**
 * Query parameters that carry one-time credentials (email verify, password
 * reset) in transactional mail links. Their values must never reach a log.
 */
const SENSITIVE_QUERY_PARAM =
  /([?&](?:token|access_token|refresh_token|reset_token|verification_token|code|invite_code)=)[^&\s#]+/gi;

export function redactMailText(text: string): string {
  return text.replace(SENSITIVE_QUERY_PARAM, '$1<redacted>');
}

export class ConsoleMailer implements Mailer {
  private readonly logger = new Logger(ConsoleMailer.name);

  send(message: MailMessage): Promise<void> {
    this.logger.log({
      to: message.to,
      subject: message.subject,
      text: redactMailText(message.text),
    });
    return Promise.resolve();
  }
}
