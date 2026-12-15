import { toPaymentReceipt } from './payment-receipt';

describe('payment receipt mapping', () => {
  it('builds a receipt only for paid payments', () => {
    const paid = toPaymentReceipt({
      id: 'pay-1',
      planCode: 'student_monthly',
      amountToman: 700_000,
      authority: 'A1',
      refId: '98765',
      provider: 'zarinpal',
      status: 'paid',
      updatedAt: new Date('2026-08-26T10:00:00.000Z'),
    });
    expect(paid).toMatchObject({
      paymentId: 'pay-1',
      planNameFa: 'پلن دانش‌آموز ماهانه',
      amountToman: 700_000,
      authority: 'A1',
      refId: '98765',
    });
    expect(
      toPaymentReceipt({
        id: 'pay-2',
        planCode: 'student_monthly',
        amountToman: 700_000,
        authority: 'A2',
        refId: null,
        provider: 'zarinpal',
        status: 'failed',
        updatedAt: new Date(),
      }),
    ).toBeNull();
  });
});
