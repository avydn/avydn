import { Inject, Injectable, Logger } from '@nestjs/common';
import { MAILER, type Mailer } from '../../mail/domain/mailer';
import { buildPaymentReceiptEmail } from '../../mail/domain/templates';
import { GetUserContactUseCase } from '../../profile/application/get-user-contact.use-case';
import { BillingDomainError } from '../domain/billing.errors';
import type {
  BillingEntitlement,
  CompletePaymentInput,
  CompletePaymentResult,
} from '../domain/billing.types';
import { formatFaDateTimeTehran, formatFaToman } from '../domain/calendar';
import {
  isGatewayOkStatus,
  type PaymentOutcome,
} from '../domain/payment-outcome';
import { toPaymentReceipt } from '../domain/payment-receipt';
import { isExpiringSoon } from '../domain/expiry-reminder';
import {
  FREE_DAILY_QUESTION_LIMIT,
  getPlan,
  tomanToRial,
} from '../domain/plans';
import {
  BILLING_REPOSITORY,
  type BillingRepository,
  type PaymentRecord,
  type SubscriptionRecord,
} from '../infrastructure/persistence/billing.repository';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../infrastructure/payment/payment.gateway';

@Injectable()
export class CompletePaymentUseCase {
  private readonly logger = new Logger(CompletePaymentUseCase.name);

  constructor(
    @Inject(BILLING_REPOSITORY)
    private readonly billing: BillingRepository,
    @Inject(PAYMENT_GATEWAY)
    private readonly gateway: PaymentGateway,
    @Inject(MAILER) private readonly mailer: Mailer,
    private readonly contacts: GetUserContactUseCase,
  ) {}

  async execute(input: CompletePaymentInput): Promise<CompletePaymentResult> {
    const authority = input.authority?.trim() ?? '';
    if (!authority) {
      return failedResult('missing_authority');
    }

    const payment = await this.billing.findPaymentByAuthority(authority);
    if (!payment) {
      return failedResult('not_found');
    }

    if (!isGatewayOkStatus(input.status)) {
      // Conditional claim: if the payment completed concurrently this is a
      // no-op and the successful path keeps its result (#113).
      const marked = await this.billing.markPaymentFailed(payment.id, {
        status: input.status,
        authority,
      });
      return failedResult('cancelled', {
        alreadyProcessed: !marked.applied,
        paymentId: payment.id,
        planCode: payment.planCode,
      });
    }

    if (payment.status === 'paid') {
      return this.paidResult(payment);
    }

    if (payment.status !== 'pending') {
      return failedResult('gateway_failed', {
        alreadyProcessed: true,
        paymentId: payment.id,
        planCode: payment.planCode,
      });
    }

    const plan = getPlan(payment.planCode);
    if (!plan?.purchasable) {
      throw new BillingDomainError('VALIDATION', 'پلن پرداخت نامعتبر است.');
    }

    try {
      const verified = await this.gateway.verifyPayment({
        authority: payment.authority,
        amountRial: tomanToRial(payment.amountToman),
      });

      const completed = await this.billing.completePaidPayment({
        paymentId: payment.id,
        refId: verified.refId,
        rawPayload: verified.raw,
        now: new Date(),
        periodDays: plan.periodDays,
        planCode: plan.code,
        provider: payment.provider,
      });

      const receipt = toPaymentReceipt(completed.payment);
      if (!completed.alreadyProcessed && receipt) {
        await this.sendReceiptEmail(completed.payment);
      }

      return {
        alreadyProcessed: completed.alreadyProcessed,
        status: 'paid',
        outcome: completed.alreadyProcessed ? 'already_processed' : 'paid',
        paymentId: payment.id,
        planCode: payment.planCode,
        subscription: toEntitlement(
          completed.subscription,
          payment.beneficiaryUserId,
        ),
        receipt,
      };
    } catch (error) {
      if (
        error instanceof BillingDomainError &&
        error.code === 'PAYMENT_FAILED'
      ) {
        const marked = await this.billing.markPaymentFailed(payment.id, {
          authority,
          reason: 'verify_rejected',
        });
        if (!marked.applied && marked.payment.status === 'paid') {
          // A concurrent callback/webhook completed the payment while verify
          // was rejecting this one: the successful path wins (#113).
          return this.paidResult(marked.payment);
        }
        return failedResult('gateway_failed', {
          alreadyProcessed: !marked.applied,
          paymentId: payment.id,
          planCode: payment.planCode,
        });
      }
      throw error;
    }
  }

  private async paidResult(
    payment: PaymentRecord,
  ): Promise<CompletePaymentResult> {
    const live = await this.billing.findLiveSubscription(
      payment.beneficiaryUserId,
      new Date(),
    );
    return {
      alreadyProcessed: true,
      status: 'paid',
      outcome: 'already_processed',
      paymentId: payment.id,
      planCode: payment.planCode,
      subscription: live
        ? toEntitlement(live, payment.beneficiaryUserId)
        : null,
      receipt: toPaymentReceipt(payment),
    };
  }

  private async sendReceiptEmail(payment: PaymentRecord): Promise<void> {
    const receipt = toPaymentReceipt(payment);
    if (!receipt) {
      return;
    }
    try {
      const contact = await this.contacts.execute(payment.payerUserId);
      const to = contact?.email?.trim();
      if (!to) {
        this.logger.warn(
          `No payer email for payment ${payment.id}; receipt email skipped`,
        );
        return;
      }
      const message = buildPaymentReceiptEmail({
        fullName: contact?.fullName,
        planNameFa: receipt.planNameFa,
        amountLabel: formatFaToman(receipt.amountToman),
        paidAtLabel: formatFaDateTimeTehran(receipt.paidAt),
        authority: receipt.authority,
        refId: receipt.refId ?? '—',
      });
      await this.mailer.send({ to, ...message });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Failed to send payment receipt for ${payment.id}: ${detail}`,
      );
    }
  }
}

function failedResult(
  outcome: PaymentOutcome,
  extras: {
    alreadyProcessed?: boolean;
    paymentId?: string;
    planCode?: string;
  } = {},
): CompletePaymentResult {
  return {
    alreadyProcessed: extras.alreadyProcessed ?? false,
    status: 'failed',
    outcome,
    paymentId: extras.paymentId ?? '',
    planCode: extras.planCode ?? '',
    subscription: null,
    receipt: null,
  };
}

function toEntitlement(
  subscription: SubscriptionRecord,
  beneficiaryUserId: string,
): BillingEntitlement {
  const plan = getPlan(subscription.planCode);
  return {
    beneficiaryUserId,
    planCode: subscription.planCode,
    status: 'active',
    startsAt: subscription.startsAt,
    endsAt: subscription.endsAt,
    dailyQuestionLimit: plan?.dailyQuestionLimit ?? FREE_DAILY_QUESTION_LIMIT,
    provider: subscription.provider,
    expiringSoon: isExpiringSoon('active', subscription.endsAt, new Date()),
  };
}
