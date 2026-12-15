/**
 * Refund eligibility for avydn/avydn#6 (owner decision, Channel A).
 *
 * A payment is refundable only when BOTH hold:
 *  1. `now` is within 7 days of `paidAt` (inclusive boundary), and
 *  2. there was no meaningful use of the service after payment
 *     (`hasMeaningfulUseAfterPayment` is precomputed by the repository from
 *     auditable signals: AI-tutor messages / usage-quota consumption,
 *     exam attempts and study sessions by the beneficiary after `paidAt`).
 *
 * `paidAt` is Payment.updatedAt while status='paid' — there is no paid_at
 * column, and the payment row is not updated between settle and refund, so
 * updatedAt is exactly the settle time (same anchor the receipt uses).
 */

export const REFUND_WINDOW_DAYS = 7;
export const REFUND_WINDOW_MS = REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000;

export type RefundIneligibilityCode =
  'PAYMENT_NOT_PAID' | 'WINDOW_EXPIRED' | 'USE_AFTER_PAYMENT';

export type RefundEligibilityInput = {
  paymentStatus: string;
  paidAt: Date;
  hasMeaningfulUseAfterPayment: boolean;
  now: Date;
};

export type RefundEligibility =
  | { eligible: true }
  | { eligible: false; code: RefundIneligibilityCode; reasonFa: string };

export function evaluateRefundEligibility(
  input: RefundEligibilityInput,
): RefundEligibility {
  if (input.paymentStatus !== 'paid') {
    return {
      eligible: false,
      code: 'PAYMENT_NOT_PAID',
      reasonFa: 'فقط پرداخت موفق قابل استرداد است.',
    };
  }
  const elapsedMs = input.now.getTime() - input.paidAt.getTime();
  if (elapsedMs < 0 || elapsedMs > REFUND_WINDOW_MS) {
    return {
      eligible: false,
      code: 'WINDOW_EXPIRED',
      reasonFa: 'مهلت ۷ روزه استرداد این پرداخت به پایان رسیده است.',
    };
  }
  if (input.hasMeaningfulUseAfterPayment) {
    return {
      eligible: false,
      code: 'USE_AFTER_PAYMENT',
      reasonFa: 'پس از پرداخت از خدمات استفاده شده است و استرداد ممکن نیست.',
    };
  }
  return { eligible: true };
}
