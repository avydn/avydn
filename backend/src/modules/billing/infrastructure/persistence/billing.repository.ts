export const BILLING_REPOSITORY = Symbol('BILLING_REPOSITORY');

export type SubscriptionStatus = 'active' | 'canceled' | 'expired' | 'pending';
export type PaymentStatus = 'pending' | 'paid' | 'failed';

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
  markPaymentFailed(
    paymentId: string,
    rawPayload: unknown,
  ): Promise<PaymentRecord>;
  listLiveSubscriptionsEndingSoon(
    now: Date,
    until: Date,
  ): Promise<SubscriptionRecord[]>;
  markExpiryReminderSent(subscriptionId: string, endsAt: Date): Promise<void>;
}
