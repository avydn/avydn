import type { PaymentOutcome } from './payment-outcome';
import type { PaymentReceipt } from './payment-receipt';

export type { PaymentReceipt } from './payment-receipt';

export type EntitlementStatus = 'free' | 'active' | 'expired';

export type BillingEntitlement = {
  beneficiaryUserId: string;
  planCode: string;
  status: EntitlementStatus;
  startsAt: Date | null;
  endsAt: Date | null;
  dailyQuestionLimit: number;
  provider: string | null;
  expiringSoon: boolean;
};

export type CheckoutCommand = {
  planCode: string;
  studentId?: string;
  acceptedTerms: boolean;
};

export type CheckoutResult = {
  paymentId: string;
  authority: string;
  paymentUrl: string;
  amountToman: number;
  planCode: string;
  provider: string;
};

export type CompletePaymentInput = {
  authority?: string | null;
  status?: string;
};

export type CompletePaymentResult = {
  alreadyProcessed: boolean;
  status: 'paid' | 'failed';
  outcome: PaymentOutcome;
  paymentId: string;
  planCode: string;
  subscription: BillingEntitlement | null;
  receipt: PaymentReceipt | null;
};
