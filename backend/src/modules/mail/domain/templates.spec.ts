import {
  buildExpiryReminderEmail,
  buildPasswordResetEmail,
  buildPaymentReceiptEmail,
  buildVerifyEmail,
} from './templates';

describe('mail templates', () => {
  const reset = buildPasswordResetEmail({
    fullName: 'آوا',
    link: 'http://localhost:3000/reset-password?token=plain-reset-token',
    expiresLabel: '۶۰ دقیقه',
  });
  const verify = buildVerifyEmail({
    fullName: 'آوا',
    link: 'http://localhost:3000/verify-email?token=plain-verify-token',
    expiresLabel: '۲۴ ساعت',
  });
  const receipt = buildPaymentReceiptEmail({
    fullName: 'آوا',
    planNameFa: 'پلن دانش‌آموز ماهانه',
    amountLabel: '۷۰۰٬۰۰۰ تومان',
    paidAtLabel: '۵ شهریور ۱۴۰۵، ۱۲:۰۰',
    authority: 'A000000000000000000000000000000000',
    refId: '98765',
  });
  const expiry = buildExpiryReminderEmail({
    fullName: 'آوا',
    planNameFa: 'پلن دانش‌آموز ماهانه',
    endsAtLabel: '۸ شهریور ۱۴۰۵، ۱۲:۰۰',
    billingLink: 'http://localhost:3000/billing',
  });

  it('does not leak JWT or chat content', () => {
    for (const message of [reset, verify, receipt, expiry]) {
      const blob = `${message.subject}\n${message.text}\n${message.html}`;
      expect(blob).not.toMatch(/eyJ[A-Za-z0-9_-]+\./);
      expect(blob.toLowerCase()).not.toContain('bearer ');
      expect(blob.toLowerCase()).not.toContain('refresh');
      expect(blob).not.toContain('accessToken');
      expect(blob).not.toContain('گفتگو');
    }
  });

  it('includes the product name, link, and expiry', () => {
    expect(reset.subject).toContain('Novis');
    expect(reset.text).toContain(
      'http://localhost:3000/reset-password?token=plain-reset-token',
    );
    expect(reset.text).toContain('۶۰ دقیقه');
    expect(verify.text).toContain(
      'http://localhost:3000/verify-email?token=plain-verify-token',
    );
    expect(verify.text).toContain('۲۴ ساعت');
  });

  it('includes amount, plan, Jalali date, and gateway tracking numbers', () => {
    expect(receipt.subject).toContain('Novis');
    expect(receipt.text).toContain('۷۰۰٬۰۰۰ تومان');
    expect(receipt.text).toContain('پلن دانش‌آموز ماهانه');
    expect(receipt.text).toContain('۵ شهریور ۱۴۰۵، ۱۲:۰۰');
    expect(receipt.text).toContain('A000000000000000000000000000000000');
    expect(receipt.text).toContain('98765');
  });

  it('includes the plan, Jalali end date, and billing link', () => {
    expect(expiry.subject).toContain('Novis');
    expect(expiry.text).toContain('پلن دانش‌آموز ماهانه');
    expect(expiry.text).toContain('۸ شهریور ۱۴۰۵، ۱۲:۰۰');
    expect(expiry.text).toContain('http://localhost:3000/billing');
    expect(expiry.text).toContain('۱۰ سوال');
  });
});
