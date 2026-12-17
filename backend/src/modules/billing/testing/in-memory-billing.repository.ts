/* eslint-disable @typescript-eslint/require-await */
import { randomUUID } from 'node:crypto';
import { extendSubscriptionEnd } from '../domain/subscription-period';
import type {
  BillingRepository,
  CompletePaidPaymentInput,
  CompletePaidPaymentResult,
  CompleteRefundInput,
  CreatePaymentInput,
  CreateRefundRequestInput,
  MarkPaymentFailedResult,
  PaymentRecord,
  RefundRequestRecord,
  RefundRequestStatus,
  SubscriptionRecord,
} from '../infrastructure/persistence/billing.repository';

const ACTIVE_REFUND_STATUSES: RefundRequestStatus[] = [
  'pending_review',
  'approved',
  'processing',
  'refunded',
];

function clonePayment(row: PaymentRecord): PaymentRecord {
  return { ...row };
}

function cloneSubscription(row: SubscriptionRecord): SubscriptionRecord {
  return { ...row };
}

function cloneRefund(row: RefundRequestRecord): RefundRequestRecord {
  return { ...row };
}

/** In-memory BillingRepository for unit tests. */
export class InMemoryBillingRepository implements BillingRepository {
  payments = new Map<string, PaymentRecord>();
  subscriptions = new Map<string, SubscriptionRecord>();
  refundRequests = new Map<string, RefundRequestRecord>();
  /** Test seed: beneficiary activity after payment (chat/quota/exam/study). */
  postPaymentUse: Array<{ beneficiaryUserId: string; at: Date }> = [];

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
  ): Promise<MarkPaymentFailedResult> {
    const payment = this.payments.get(paymentId);
    if (!payment) throw new Error('missing payment');
    // Mirror the Prisma `updateMany where status: 'pending'` claim (#113).
    if (payment.status !== 'pending') {
      return { applied: false, payment: clonePayment(payment) };
    }
    payment.status = 'failed';
    payment.rawPayload = rawPayload;
    payment.updatedAt = new Date();
    return { applied: true, payment: clonePayment(payment) };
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

  async createRefundRequest(
    input: CreateRefundRequestInput,
  ): Promise<RefundRequestRecord> {
    if (
      [...this.refundRequests.values()].some(
        (item) => item.idempotencyKey === input.idempotencyKey,
      )
    ) {
      throw new Error('duplicate idempotencyKey');
    }
    const now = new Date();
    const record: RefundRequestRecord = {
      id: input.id,
      paymentId: input.paymentId,
      subscriptionId: input.subscriptionId,
      requestedByUserId: input.requestedByUserId,
      amountToman: input.amountToman,
      reason: input.reason,
      status: 'pending_review',
      reviewedByUserId: null,
      reviewedAt: null,
      reviewReason: null,
      gatewayRefundRef: null,
      idempotencyKey: input.idempotencyKey,
      createdAt: now,
      updatedAt: now,
    };
    this.refundRequests.set(record.id, record);
    return cloneRefund(record);
  }

  async findRefundRequestById(id: string): Promise<RefundRequestRecord | null> {
    const row = this.refundRequests.get(id);
    return row ? cloneRefund(row) : null;
  }

  async findRefundRequestByIdempotencyKey(
    key: string,
  ): Promise<RefundRequestRecord | null> {
    const row = [...this.refundRequests.values()].find(
      (item) => item.idempotencyKey === key,
    );
    return row ? cloneRefund(row) : null;
  }

  async findActiveRefundRequestForPayment(
    paymentId: string,
  ): Promise<RefundRequestRecord | null> {
    const matches = [...this.refundRequests.values()]
      .filter(
        (item) =>
          item.paymentId === paymentId &&
          ACTIVE_REFUND_STATUSES.includes(item.status),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return matches[0] ? cloneRefund(matches[0]) : null;
  }

  async listRefundRequestsForPayer(
    payerUserId: string,
  ): Promise<RefundRequestRecord[]> {
    return [...this.refundRequests.values()]
      .filter((item) => item.requestedByUserId === payerUserId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map(cloneRefund);
  }

  async listRefundRequests(): Promise<RefundRequestRecord[]> {
    return [...this.refundRequests.values()]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map(cloneRefund);
  }

  async claimRefundForProcessing(input: {
    refundRequestId: string;
    reviewedByUserId: string;
    now: Date;
  }): Promise<RefundRequestRecord | null> {
    const row = this.refundRequests.get(input.refundRequestId);
    if (!row || row.status !== 'pending_review') return null;
    row.status = 'processing';
    row.reviewedByUserId = input.reviewedByUserId;
    row.reviewedAt = input.now;
    row.updatedAt = input.now;
    return cloneRefund(row);
  }

  async rejectRefundRequest(input: {
    refundRequestId: string;
    reviewedByUserId: string;
    reviewReason: string;
    now: Date;
  }): Promise<RefundRequestRecord | null> {
    const row = this.refundRequests.get(input.refundRequestId);
    if (!row || row.status !== 'pending_review') return null;
    row.status = 'rejected';
    row.reviewedByUserId = input.reviewedByUserId;
    row.reviewedAt = input.now;
    row.reviewReason = input.reviewReason;
    row.updatedAt = input.now;
    return cloneRefund(row);
  }

  async completeRefund(
    input: CompleteRefundInput,
  ): Promise<RefundRequestRecord> {
    const row = this.refundRequests.get(input.refundRequestId);
    if (!row || row.status !== 'processing') {
      throw new Error('Refund request could not be completed');
    }
    row.status = 'refunded';
    row.gatewayRefundRef = input.gatewayRefundRef;
    row.updatedAt = input.now;
    const payment = this.payments.get(row.paymentId);
    if (payment && payment.status === 'paid') {
      payment.status = 'refunded';
      payment.updatedAt = input.now;
    }
    if (row.subscriptionId) {
      const subscription = this.subscriptions.get(row.subscriptionId);
      if (subscription && subscription.status === 'active') {
        subscription.status = 'canceled';
        subscription.updatedAt = input.now;
      }
    }
    return cloneRefund(row);
  }

  async failRefundRequest(input: {
    refundRequestId: string;
    now: Date;
  }): Promise<RefundRequestRecord> {
    const row = this.refundRequests.get(input.refundRequestId);
    if (!row) throw new Error('missing refund request');
    row.status = 'failed';
    row.updatedAt = input.now;
    return cloneRefund(row);
  }

  async hasMeaningfulUseAfterPayment(
    beneficiaryUserId: string,
    since: Date,
  ): Promise<boolean> {
    return this.postPaymentUse.some(
      (item) =>
        item.beneficiaryUserId === beneficiaryUserId &&
        item.at.getTime() > since.getTime(),
    );
  }
}
