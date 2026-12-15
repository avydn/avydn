import type { MailMessage, Mailer } from '../domain/mailer';

export class InMemoryMailer implements Mailer {
  readonly sent: MailMessage[] = [];

  send(message: MailMessage): Promise<void> {
    this.sent.push({ ...message });
    return Promise.resolve();
  }

  clear(): void {
    this.sent.length = 0;
  }
}
