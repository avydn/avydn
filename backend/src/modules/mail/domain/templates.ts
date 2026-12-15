const PRODUCT = 'Novis';
const FALLBACK_NAME = 'کاربر نوویس';

export type LinkEmailInput = {
  fullName: string | null | undefined;
  link: string;
  expiresLabel: string;
};

function displayName(fullName: string | null | undefined): string {
  const trimmed = fullName?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : FALLBACK_NAME;
}

function wrapHtml(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;background:#f3f7f6;font-family:Tahoma,Arial,sans-serif;color:#0a1f1e;">
    <div style="max-width:560px;margin:24px auto;padding:24px;background:#ffffff;border-radius:16px;">
      <p style="font-size:20px;font-weight:800;margin:0 0 16px;">${escapeHtml(PRODUCT)}</p>
      ${body}
    </div>
  </body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildPasswordResetEmail(input: LinkEmailInput): {
  subject: string;
  text: string;
  html: string;
} {
  const name = displayName(input.fullName);
  const subject = `بازیابی رمز عبور ${PRODUCT}`;
  const text = [
    `سلام ${name}`,
    '',
    `برای تعیین رمز جدید در ${PRODUCT} این پیوند را باز کنید.`,
    `اعتبار پیوند: ${input.expiresLabel}.`,
    '',
    input.link,
    '',
    'اگر این درخواست از طرف شما نبوده، این نامه را نادیده بگیرید.',
    '',
    PRODUCT,
  ].join('\n');
  const html = wrapHtml(
    subject,
    `<p>سلام ${escapeHtml(name)}</p>
     <p>برای تعیین رمز جدید این دکمه را بزنید. اعتبار پیوند: ${escapeHtml(input.expiresLabel)}.</p>
     <p><a href="${escapeHtml(input.link)}" style="display:inline-block;padding:12px 18px;background:#0d9488;color:#ffffff;text-decoration:none;border-radius:12px;font-weight:700;">تعیین رمز جدید</a></p>
     <p style="font-size:13px;color:#4a6563;">اگر دکمه کار نکرد، این نشانی را در مرورگر باز کنید:<br />${escapeHtml(input.link)}</p>
     <p style="font-size:13px;color:#4a6563;">اگر این درخواست از طرف شما نبوده، این نامه را نادیده بگیرید.</p>`,
  );
  return { subject, text, html };
}

export type PaymentReceiptEmailInput = {
  fullName: string | null | undefined;
  planNameFa: string;
  amountLabel: string;
  paidAtLabel: string;
  authority: string;
  refId: string;
};

export function buildPaymentReceiptEmail(input: PaymentReceiptEmailInput): {
  subject: string;
  text: string;
  html: string;
} {
  const name = displayName(input.fullName);
  const subject = `رسید پرداخت ${PRODUCT}`;
  const text = [
    `سلام ${name}`,
    '',
    `پرداخت اشتراک شما در ${PRODUCT} با موفقیت ثبت شد.`,
    `مبلغ: ${input.amountLabel}`,
    `پلن: ${input.planNameFa}`,
    `تاریخ: ${input.paidAtLabel}`,
    `شماره پیگیری درگاه (authority): ${input.authority}`,
    `کد مرجع زرین‌پال (ref_id): ${input.refId}`,
    '',
    'این نامه رسید پرداخت است. اگر این خرید از طرف شما نبوده با پشتیبانی تماس بگیرید.',
    '',
    PRODUCT,
  ].join('\n');
  const html = wrapHtml(
    subject,
    `<p>سلام ${escapeHtml(name)}</p>
     <p>پرداخت اشتراک شما با موفقیت ثبت شد.</p>
     <table style="width:100%;border-collapse:collapse;font-size:14px;">
       <tr><td style="padding:6px 0;color:#4a6563;">مبلغ</td><td style="padding:6px 0;font-weight:700;">${escapeHtml(input.amountLabel)}</td></tr>
       <tr><td style="padding:6px 0;color:#4a6563;">پلن</td><td style="padding:6px 0;font-weight:700;">${escapeHtml(input.planNameFa)}</td></tr>
       <tr><td style="padding:6px 0;color:#4a6563;">تاریخ</td><td style="padding:6px 0;font-weight:700;">${escapeHtml(input.paidAtLabel)}</td></tr>
       <tr><td style="padding:6px 0;color:#4a6563;">شماره پیگیری درگاه</td><td style="padding:6px 0;font-weight:700;direction:ltr;text-align:right;">${escapeHtml(input.authority)}</td></tr>
       <tr><td style="padding:6px 0;color:#4a6563;">کد مرجع زرین‌پال</td><td style="padding:6px 0;font-weight:700;direction:ltr;text-align:right;">${escapeHtml(input.refId)}</td></tr>
     </table>
     <p style="font-size:13px;color:#4a6563;">این نامه رسید پرداخت است. اگر این خرید از طرف شما نبوده با پشتیبانی تماس بگیرید.</p>`,
  );
  return { subject, text, html };
}

export type ExpiryReminderEmailInput = {
  fullName: string | null | undefined;
  planNameFa: string;
  endsAtLabel: string;
  billingLink: string;
};

export function buildExpiryReminderEmail(input: ExpiryReminderEmailInput): {
  subject: string;
  text: string;
  html: string;
} {
  const name = displayName(input.fullName);
  const subject = `یادآوری انقضای اشتراک ${PRODUCT}`;
  const text = [
    `سلام ${name}`,
    '',
    `اشتراک ${input.planNameFa} تا ${input.endsAtLabel} اعتبار دارد.`,
    'پس از آن سهمیه پرسش روزانه به ۱۰ سوال برمی‌گردد مگر تمدید کنید.',
    '',
    'برای تمدید این پیوند را باز کنید:',
    input.billingLink,
    '',
    PRODUCT,
  ].join('\n');
  const html = wrapHtml(
    subject,
    `<p>سلام ${escapeHtml(name)}</p>
     <p>اشتراک ${escapeHtml(input.planNameFa)} تا ${escapeHtml(input.endsAtLabel)} اعتبار دارد.</p>
     <p>پس از آن سهمیه پرسش روزانه به ۱۰ سوال برمی‌گردد مگر تمدید کنید.</p>
     <p><a href="${escapeHtml(input.billingLink)}" style="display:inline-block;padding:12px 18px;background:#0d9488;color:#ffffff;text-decoration:none;border-radius:12px;font-weight:700;">تمدید اشتراک</a></p>
     <p style="font-size:13px;color:#4a6563;">اگر دکمه کار نکرد، این نشانی را در مرورگر باز کنید:<br />${escapeHtml(input.billingLink)}</p>`,
  );
  return { subject, text, html };
}

export function buildVerifyEmail(input: LinkEmailInput): {
  subject: string;
  text: string;
  html: string;
} {
  const name = displayName(input.fullName);
  const subject = `تأیید ایمیل ${PRODUCT}`;
  const text = [
    `سلام ${name}`,
    '',
    `برای تأیید ایمیل حساب ${PRODUCT} این پیوند را باز کنید.`,
    `اعتبار پیوند: ${input.expiresLabel}.`,
    '',
    input.link,
    '',
    'تا وقتی ایمیل تأیید نشود، خرید اشتراک دانش‌آموز ممکن نیست. پلن رایگان در دسترس است.',
    '',
    PRODUCT,
  ].join('\n');
  const html = wrapHtml(
    subject,
    `<p>سلام ${escapeHtml(name)}</p>
     <p>برای تأیید ایمیل حساب، این دکمه را بزنید. اعتبار پیوند: ${escapeHtml(input.expiresLabel)}.</p>
     <p><a href="${escapeHtml(input.link)}" style="display:inline-block;padding:12px 18px;background:#0d9488;color:#ffffff;text-decoration:none;border-radius:12px;font-weight:700;">تأیید ایمیل</a></p>
     <p style="font-size:13px;color:#4a6563;">اگر دکمه کار نکرد، این نشانی را در مرورگر باز کنید:<br />${escapeHtml(input.link)}</p>
     <p style="font-size:13px;color:#4a6563;">تا وقتی ایمیل تأیید نشود، خرید اشتراک ممکن نیست. پلن رایگان در دسترس است.</p>`,
  );
  return { subject, text, html };
}
