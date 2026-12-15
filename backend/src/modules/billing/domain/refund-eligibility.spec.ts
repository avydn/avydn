import { evaluateRefundEligibility } from './refund-eligibility';

const PAID_AT = new Date('2026-12-01T10:00:00.000Z');

function at(daysAfter: number): Date {
  return new Date(PAID_AT.getTime() + daysAfter * 24 * 60 * 60 * 1000);
}

describe('evaluateRefundEligibility', () => {
  const base = {
    paymentStatus: 'paid',
    paidAt: PAID_AT,
    hasMeaningfulUseAfterPayment: false,
  };

  it('is eligible inside the 7-day window with no use after payment', () => {
    expect(evaluateRefundEligibility({ ...base, now: at(3) })).toEqual({
      eligible: true,
    });
  });

  it('is eligible exactly at the 7-day boundary', () => {
    expect(evaluateRefundEligibility({ ...base, now: at(7) })).toEqual({
      eligible: true,
    });
  });

  it('rejects after the 7-day window', () => {
    const result = evaluateRefundEligibility({ ...base, now: at(7.1) });
    expect(result).toMatchObject({ eligible: false, code: 'WINDOW_EXPIRED' });
  });

  it('rejects meaningful use after payment', () => {
    const result = evaluateRefundEligibility({
      ...base,
      now: at(1),
      hasMeaningfulUseAfterPayment: true,
    });
    expect(result).toMatchObject({
      eligible: false,
      code: 'USE_AFTER_PAYMENT',
    });
  });

  it.each(['pending', 'failed', 'refunded'])(
    'rejects a %s payment',
    (paymentStatus) => {
      const result = evaluateRefundEligibility({
        ...base,
        paymentStatus,
        now: at(1),
      });
      expect(result).toMatchObject({
        eligible: false,
        code: 'PAYMENT_NOT_PAID',
      });
    },
  );
});
