import { getPlan } from './plans';

export type PaymentReceipt = {
  paymentId: string;
  planCode: string;
  planNameFa: string;
  amountToman: number;
  paidAt: Date;
  authority: string;
  refId: string | null;
  provider: string;
};

export type ReceiptPaymentSnapshot = {
  id: string;
  planCode: string;
  amountToman: number;
  authority: string;
  refId: string | null;
  provider: string;
  status: string;
  updatedAt: Date;
};

export function toPaymentReceipt(
  payment: ReceiptPaymentSnapshot,
): PaymentReceipt | null {
  if (payment.status !== 'paid') {
    return null;
  }
  const plan = getPlan(payment.planCode);
  return {
    paymentId: payment.id,
    planCode: payment.planCode,
    planNameFa: plan?.nameFa ?? payment.planCode,
    amountToman: payment.amountToman,
    paidAt: payment.updatedAt,
    authority: payment.authority,
    refId: payment.refId,
    provider: payment.provider,
  };
}
