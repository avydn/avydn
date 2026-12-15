/* eslint-disable @typescript-eslint/require-await */
import { randomUUID } from 'node:crypto';
import { extendSubscriptionEnd } from '../domain/subscription-period';
import type {
  BillingRepository,
  CompletePaidPaymentInput,
  CompletePaidPaymentResult,
  CreatePaymentInput,
  PaymentRecord,
  SubscriptionRecord,
} from '../infrastructure/persistence/billing.repository';

function clonePayment(row: PaymentRecord): PaymentRecord {
  return { ...row };
}

function cloneSubscription(row: SubscriptionRecord): SubscriptionRecord {
  return { ...row };
}

/** In-memory BillingRepository for unit tests. */
export class InMemoryBillingRepository implements BillingRepository {
  payments = new Map<string, PaymentRecord>();
  subscriptions = new Map<string, SubscriptionRecord>();

  async createPayment(input: CreatePaymentInput): Promise<PaymentRecord> {
    const now = new Date();
    const record: PaymentRecord = {
      id: input.id,
      payerUserId: input.payerUserId,
      beneficiaryUserId: input.beneficiaryUserId,
      subscriptionId: null,
      planCode: input.planCode,
      amountToman: input.amountToman,
      provider: input.provider,
      authority: input.authority,
      refId: null,
      status: 'pending',
      rawPayload: null,
      createdAt: now,
      updatedAt: now,
    };
    this.payments.set(record.id, record);
    return clonePayment(record);
  }

  async findPaymentById(id: string): Promise<PaymentRecord | null> {
    const row = this.payments.get(id);
    return row ? clonePayment(row) : null;
  }

  async findPaymentByAuthority(
    authority: string,
  ): Promise<PaymentRecord | null> {
    const row = [...this.payments.values()].find(
      (item) => item.authority === authority,
    );
    return row ? clonePayment(row) : null;
  }

  async findLatestPaidForBeneficiary(
    beneficiaryUserId: string,
  ): Promise<PaymentRecord | null> {
    return this.latestPaid(
      (item) => item.beneficiaryUserId === beneficiaryUserId,
    );
  }

  async findLatestPaidByPayer(
    payerUserId: string,
  ): Promise<PaymentRecord | null> {
    return this.latestPaid((item) => item.payerUserId === payerUserId);
  }

  private latestPaid(
    match: (item: PaymentRecord) => boolean,
  ): PaymentRecord | null {
    const matches = [...this.payments.values()]
      .filter((item) => item.status === 'paid' && match(item))
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    return matches[0] ? clonePayment(matches[0]) : null;
  }

  async findLiveSubscription(
    userId: string,
    now: Date,
  ): Promise<SubscriptionRecord | null> {
    const matches = [...this.subscriptions.values()]
      .filter(
        (item) =>
          item.userId === userId &&
          item.status === 'active' &&
          item.endsAt.getTime() > now.getTime(),
      )
      .sort((a, b) => b.endsAt.getTime() - a.endsAt.getTime());
    return matches[0] ? cloneSubscription(matches[0]) : null;
  }

  async findLatestSubscription(
    userId: string,
  ): Promise<SubscriptionRecord | null> {
    const matches = [...this.subscriptions.values()]
      .filter((item) => item.userId === userId)
      .sort((a, b) => b.endsAt.getTime() - a.endsAt.getTime());
    return matches[0] ? cloneSubscription(matches[0]) : null;
  }

  async completePaidPayment(
    input: CompletePaidPaymentInput,
  ): Promise<CompletePaidPaymentResult> {
    const payment = this.payments.get(input.paymentId);
    if (!payment) {
      throw new Error('Payment missing inside complete transaction');
    }

    if (payment.status === 'paid') {
      const existing = payment.subscriptionId
        ? this.subscriptions.get(payment.subscriptionId)
        : [...this.subscriptions.values()].find(
            (item) =>
              item.userId === payment.beneficiaryUserId &&
              item.status === 'active',
          );
      if (!existing) {
        throw new Error('Paid payment has no subscription');
      }
      return {
        alreadyProcessed: true,
        payment: clonePayment(payment),
        subscription: cloneSubscription(existing),
      };
    }

    if (payment.status !== 'pending') {
      throw new Error('Payment could not be marked paid');
    }

    payment.status = 'paid';
    payment.refId = input.refId;
    payment.rawPayload = input.rawPayload;
    payment.updatedAt = input.now;

    const live = [...this.subscriptions.values()].find(
      (item) =>
        item.userId === payment.beneficiaryUserId &&
        item.status === 'active' &&
        item.endsAt.getTime() > input.now.getTime(),
    );

    let subscription: SubscriptionRecord;
    if (live) {
      live.planCode = input.planCode;
      live.provider = input.provider;
      live.endsAt = extendSubscriptionEnd(
        input.now,
        live.endsAt,
        input.periodDays,
      );
      live.reminderSentForEndsAt = null;
      live.updatedAt = input.now;
      subscription = live;
    } else {
      for (const item of this.subscriptions.values()) {
        if (
          item.userId === payment.beneficiaryUserId &&
          item.status === 'active'
        ) {
          item.status = 'expired';
          item.updatedAt = input.now;
        }
      }
      const now = input.now;
      subscription = {
        id: randomUUID(),
        userId: payment.beneficiaryUserId,
        planCode: input.planCode,
        status: 'active',
        startsAt: now,
        endsAt: extendSubscriptionEnd(now, null, input.periodDays),
        provider: input.provider,
        reminderSentForEndsAt: null,
        createdAt: now,
        updatedAt: now,
      };
      this.subscriptions.set(subscription.id, subscription);
    }

    payment.subscriptionId = subscription.id;
    return {
      alreadyProcessed: false,
      payment: clonePayment(payment),
      subscription: cloneSubscription(subscription),
    };
  }

  async markPaymentFailed(
    paymentId: string,
    rawPayload: unknown,
  ): Promise<PaymentRecord> {
    const payment = this.payments.get(paymentId);
    if (!payment) throw new Error('missing payment');
    payment.status = 'failed';
    payment.rawPayload = rawPayload;
    payment.updatedAt = new Date();
    return clonePayment(payment);
  }

  async listLiveSubscriptionsEndingSoon(
    now: Date,
    until: Date,
  ): Promise<SubscriptionRecord[]> {
    return [...this.subscriptions.values()]
      .filter(
        (item) =>
          item.status === 'active' &&
          item.endsAt.getTime() > now.getTime() &&
          item.endsAt.getTime() <= until.getTime(),
      )
      .map(cloneSubscription);
  }

  async markExpiryReminderSent(
    subscriptionId: string,
    endsAt: Date,
  ): Promise<void> {
    const subscription = this.subscriptions.get(subscriptionId);
    if (!subscription) return;
    subscription.reminderSentForEndsAt = endsAt;
    subscription.updatedAt = new Date();
  }
}
