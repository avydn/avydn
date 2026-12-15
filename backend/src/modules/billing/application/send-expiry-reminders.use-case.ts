import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MAILER, type Mailer } from '../../mail/domain/mailer';
import { buildExpiryReminderEmail } from '../../mail/domain/templates';
import { GetUserContactUseCase } from '../../profile/application/get-user-contact.use-case';
import { formatFaDateTimeTehran } from '../domain/calendar';
import {
  alreadySentExpiryReminder,
  EXPIRY_REMINDER_DAYS,
} from '../domain/expiry-reminder';
import { getPlan } from '../domain/plans';
import { addCalendarDays } from '../domain/subscription-period';
import {
  BILLING_REPOSITORY,
  type BillingRepository,
} from '../infrastructure/persistence/billing.repository';

export type ExpiryReminderRunResult = {
  scanned: number;
  sent: number;
};

@Injectable()
export class SendExpiryRemindersUseCase {
  private readonly logger = new Logger(SendExpiryRemindersUseCase.name);

  constructor(
    @Inject(BILLING_REPOSITORY)
    private readonly billing: BillingRepository,
    @Inject(MAILER) private readonly mailer: Mailer,
    private readonly contacts: GetUserContactUseCase,
    private readonly config: ConfigService,
  ) {}

  async execute(now = new Date()): Promise<ExpiryReminderRunResult> {
    const until = addCalendarDays(now, EXPIRY_REMINDER_DAYS);
    const candidates = await this.billing.listLiveSubscriptionsEndingSoon(
      now,
      until,
    );
    let sent = 0;

    for (const subscription of candidates) {
      if (
        alreadySentExpiryReminder(
          subscription.reminderSentForEndsAt,
          subscription.endsAt,
        )
      ) {
        continue;
      }

      const payment = await this.billing.findLatestPaidForBeneficiary(
        subscription.userId,
      );
      const payerId = payment?.payerUserId ?? subscription.userId;
      const outcome = await this.sendReminder(payerId, subscription.planCode, {
        endsAt: subscription.endsAt,
      });
      if (outcome === 'sent') {
        sent += 1;
      }
      if (outcome !== 'failed') {
        await this.billing.markExpiryReminderSent(
          subscription.id,
          subscription.endsAt,
        );
      }
    }

    return { scanned: candidates.length, sent };
  }

  private async sendReminder(
    payerUserId: string,
    planCode: string,
    input: { endsAt: Date },
  ): Promise<'sent' | 'skipped' | 'failed'> {
    try {
      const contact = await this.contacts.execute(payerUserId);
      const to = contact?.email?.trim();
      if (!to) {
        this.logger.warn(
          `No payer email for expiry reminder (user ${payerUserId})`,
        );
        return 'skipped';
      }
      const plan = getPlan(planCode);
      const base =
        this.config.get<string>('app.billing.appPublicUrl') ??
        'http://localhost:3000';
      const billingLink = `${base.replace(/\/+$/, '')}/billing`;
      const message = buildExpiryReminderEmail({
        fullName: contact?.fullName,
        planNameFa: plan?.nameFa ?? planCode,
        endsAtLabel: formatFaDateTimeTehran(input.endsAt),
        billingLink,
      });
      await this.mailer.send({ to, ...message });
      return 'sent';
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to send expiry reminder: ${detail}`);
      return 'failed';
    }
  }
}
