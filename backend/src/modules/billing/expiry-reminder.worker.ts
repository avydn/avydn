import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SendExpiryRemindersUseCase } from './application/send-expiry-reminders.use-case';

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

@Injectable()
export class ExpiryReminderWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ExpiryReminderWorker.name);
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly reminders: SendExpiryRemindersUseCase,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    const nodeEnv = this.config.get<string>('app.nodeEnv') ?? 'development';
    if (nodeEnv === 'test') {
      return;
    }
    void this.tick();
    this.timer = setInterval(() => {
      void this.tick();
    }, SIX_HOURS_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  private async tick(): Promise<void> {
    try {
      const result = await this.reminders.execute();
      if (result.sent > 0) {
        this.logger.log(
          `Sent ${result.sent} subscription expiry reminder(s) of ${result.scanned} scanned`,
        );
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.error(`Expiry reminder tick failed: ${detail}`);
    }
  }
}
