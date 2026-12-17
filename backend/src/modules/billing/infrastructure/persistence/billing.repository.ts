export const BILLING_REPOSITORY = Symbol('BILLING_REPOSITORY');

export type SubscriptionStatus = 'active' | 'canceled' | 'expired' | 'pending';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export type RefundRequestStatus =
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'processing'
  | 'refunded'
  | 'failed';

export type SubscriptionRecord = {
  id: string;
  userId: string;
  planCode: string;
  status: SubscriptionStatus;
  startsAt: Date;
  endsAt: Date;
  provider: string;
  reminderSentForEndsAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type PaymentRecord = {
  id: string;
  payerUserId: string;
  beneficiaryUserId: string;
  subscriptionId: string | null;
  planCode: string;
  amountToman: number;
  provider: string;
  authority: string;
  refId: string | null;
  status: PaymentStatus;
  rawPayload: unknown;
  createdAt: Date;
  updatedAt: Date;
};

export type CreatePaymentInput = {
  id: string;
  payerUserId: string;
  beneficiaryUserId: string;
  planCode: string;
  amountToman: number;
  provider: string;
  authority: string;
};

export type CompletePaidPaymentInput = {
  paymentId: string;
  refId: string;
  rawPayload: unknown;
  now: Date;
  periodDays: number;
  planCode: string;
  provider: string;
};

export type CompletePaidPaymentResult = {
  alreadyProcessed: boolean;
  payment: PaymentRecord;
  subscription: SubscriptionRecord;
};

export type MarkPaymentFailedResult = {
  /** True only when this call moved the payment pending -> failed. */
  applied: boolean;
  /** Row after the attempt; a terminal row is returned unchanged. */
  payment: PaymentRecord;
};

export type RefundRequestRecord = {
  id: string;
  paymentId: string;
  subscriptionId: string | null;
  requestedByUserId: string;
  amountToman: number;
  reason: string | null;
  status: RefundRequestStatus;
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  reviewReason: string | null;
  gatewayRefundRef: string | null;
  idempotencyKey: string;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateRefundRequestInput = {
  id: string;
  paymentId: string;
  subscriptionId: string | null;
  requestedByUserId: string;
  amountToman: number;
  reason: string | null;
  idempotencyKey: string;
};

export type CompleteRefundInput = {
  refundRequestId: string;
  gatewayRefundRef: string;
  now: Date;
};

export interface BillingRepository {
  createPayment(input: CreatePaymentInput): Promise<PaymentRecord>;
  findPaymentById(id: string): Promise<PaymentRecord | null>;
  findPaymentByAuthority(authority: string): Promise<PaymentRecord | null>;
  findLatestPaidForBeneficiary(
    beneficiaryUserId: string,
  ): Promise<PaymentRecord | null>;
  findLatestPaidByPayer(payerUserId: string): Promise<PaymentRecord | null>;
  findLiveSubscription(
    userId: string,
    now: Date,
  ): Promise<SubscriptionRecord | null>;
  findLatestSubscription(userId: string): Promise<SubscriptionRecord | null>;
  completePaidPayment(
    input: CompletePaidPaymentInput,
  ): Promise<CompletePaidPaymentResult>;
  /**
   * Atomic pending -> failed transition. Never overwrites a terminal payment
   * (paid/failed/refunded), so a late failure callback cannot clobber a
   * concurrently completed payment.
   */
  markPaymentFailed(
    paymentId: string,
    rawPayload: unknown,
  ): Promise<MarkPaymentFailedResult>;
  listLiveSubscriptionsEndingSoon(
    now: Date,
    until: Date,
  ): Promise<SubscriptionRecord[]>;
  markExpiryReminderSent(subscriptionId: string, endsAt: Date): Promise<void>;
  // --- Refunds (#6) ---
  createRefundRequest(
    input: CreateRefundRequestInput,
  ): Promise<RefundRequestRecord>;
  findRefundRequestById(id: string): Promise<RefundRequestRecord | null>;
  findRefundRequestByIdempotencyKey(
    key: string,
  ): Promise<RefundRequestRecord | null>;
  /** Active = pending_review/approved/processing/refunded (blocks duplicates). */
  findActiveRefundRequestForPayment(
    paymentId: string,
  ): Promise<RefundRequestRecord | null>;
  listRefundRequestsForPayer(
    payerUserId: string,
  ): Promise<RefundRequestRecord[]>;
  listRefundRequests(): Promise<RefundRequestRecord[]>;
  /**
   * Atomic pending_review -> processing claim. Returns the claimed record,
   * or null when the request was not pending_review (already claimed/done) —
   * this is what guarantees the gateway is called at most once.
   */
  claimRefundForProcessing(input: {
    refundRequestId: string;
    reviewedByUserId: string;
    now: Date;
  }): Promise<RefundRequestRecord | null>;
  /** Atomic pending_review -> rejected. Null when not pending_review. */
  rejectRefundRequest(input: {
    refundRequestId: string;
    reviewedByUserId: string;
    reviewReason: string;
    now: Date;
  }): Promise<RefundRequestRecord | null>;
  /** processing -> refunded; Payment paid -> refunded; Subscription -> canceled. */
  completeRefund(input: CompleteRefundInput): Promise<RefundRequestRecord>;
  /** processing -> failed (gateway error); Payment/Subscription untouched. */
  failRefundRequest(input: {
    refundRequestId: string;
    now: Date;
  }): Promise<RefundRequestRecord>;
  /**
   * Auditable post-payment use by the beneficiary: AI-tutor user messages,
   * usage-quota consumption, exam attempts, or study sessions after `since`.
   */
  hasMeaningfulUseAfterPayment(
    beneficiaryUserId: string,
    since: Date,
  ): Promise<boolean>;
}
