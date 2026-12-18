"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { getReceipt } from "@/lib/api/billing";
import type { PaymentOutcome, PaymentReceipt } from "@/lib/billing/types";
import { PaymentReceiptCard } from "@/components/billing/PaymentReceiptCard";

// Concrete outcomes the backend can put in the result URL. "unknown" is a
// client-side fallback, not a server value, so it is deliberately excluded
// here: a malformed URL still lets the status/code hints below apply.
const OUTCOMES: PaymentOutcome[] = [
  "paid",
  "already_processed",
  "cancelled",
  "gateway_failed",
  "missing_authority",
  "not_found",
];

const COPY: Record<
  PaymentOutcome,
  { title: string; body: string; success: boolean }
> = {
  paid: {
    title: "اشتراک فعال شد",
    body: "سقف پرسش روزانه الان ۵۰ سوال است. می‌توانید همان امروز گفتگو را ادامه دهید.",
    success: true,
  },
  already_processed: {
    title: "این پرداخت قبلاً ثبت شده",
    body: "اشتراک دوباره تمدید نشد. سهمیه همان است که بعد از پرداخت اول فعال شده بود.",
    success: true,
  },
  cancelled: {
    title: "پرداخت لغو شد",
    body: "پرداخت را لغو کردید. اشتراک جدید ساخته نشد و سهمیه همان رایگان یا قبلی است.",
    success: false,
  },
  gateway_failed: {
    title: "درگاه پرداخت را تأیید نکرد",
    body: "پرداخت در زرین‌پال ناموفق بود. اشتراک عوض نشد؛ می‌توانید دوباره از صفحهٔ پلن‌ها تلاش کنید.",
    success: false,
  },
  missing_authority: {
    title: "بازگشت از درگاه ناقص بود",
    body: "کد پیگیری پرداخت همراه بازگشت نبود. اگر مبلغی کم شد با پشتیبانی تماس بگیرید؛ سهمیه هنوز عوض نشده است.",
    success: false,
  },
  not_found: {
    title: "پرداخت پیدا نشد",
    body: "پرداخت متناظری در سیستم نیست. سهمیه تغییری نکرده است.",
    success: false,
  },
  unknown: {
    title: "وضعیت پرداخت نامشخص است",
    body: "نتیجهٔ پرداخت از درگاه به‌درستی دریافت نشد؛ نه تأییدی ثبت شده و نه ردی. اگر مبلغی از حساب شما کم شده، وضعیت اشتراک را در صفحهٔ پلن‌ها ببینید یا با پشتیبانی تماس بگیرید.",
    success: false,
  },
};

export function resolveOutcome(
  outcome: string | null,
  status: string | null,
  code: string | null,
): PaymentOutcome {
  if (outcome && OUTCOMES.includes(outcome as PaymentOutcome)) {
    return outcome as PaymentOutcome;
  }
  if (status === "paid") return "paid";
  if (code === "VALIDATION") return "missing_authority";
  if (code === "NOT_FOUND") return "not_found";
  if (code === "PAYMENT_FAILED") return "gateway_failed";
  // No concrete outcome and no recognized hint: never claim the gateway
  // rejected the payment.
  return "unknown";
}

export function BillingResult() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const fromChat = searchParams.get("from") === "chat";
  const studentId = searchParams.get("studentId");
  const outcome = resolveOutcome(
    searchParams.get("outcome"),
    searchParams.get("status"),
    searchParams.get("code"),
  );
  const copy = COPY[outcome];
  const isStudent = user?.role === "student";
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);

  useEffect(() => {
    if (!copy.success) return;
    let cancelled = false;
    void getReceipt(studentId || undefined)
      .then((next) => {
        if (!cancelled) setReceipt(next);
      })
      .catch(() => {
        if (!cancelled) setReceipt(null);
      });
    return () => {
      cancelled = true;
    };
  }, [copy.success, studentId]);

  const continueHref = isStudent ? "/chat" : "/home";
  const continueLabel = isStudent ? "ادامه گفتگو" : "بازگشت به خانه";
  const billingHref = fromChat ? "/billing?from=chat" : "/billing";

  return (
    <div className="mx-auto flex w-full max-w-xl min-w-0 flex-1 items-center px-3 py-10 sm:px-4">
      <section className="w-full rounded-[1.75rem] border border-border/80 bg-surface/90 p-8 text-center shadow-[var(--shadow-lift)]">
        <span
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
            copy.success ? "bg-soft text-primary-strong" : "bg-accent/15 text-accent-ink"
          }`}
        >
          {copy.success ? (
            <CheckCircle2 className="h-7 w-7" aria-hidden />
          ) : (
            <CircleAlert className="h-7 w-7" aria-hidden />
          )}
        </span>
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight">{copy.title}</h1>
        <p className="mt-3 text-sm leading-7 text-muted-fg">{copy.body}</p>
        {copy.success && receipt ? (
          <PaymentReceiptCard receipt={receipt} className="mt-6 text-right" />
        ) : null}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          {copy.success ? (
            <Link href={fromChat && isStudent ? "/chat" : continueHref} className="btn-primary">
              {fromChat && isStudent ? "ادامه گفتگو" : continueLabel}
            </Link>
          ) : (
            <Link href={billingHref} className="btn-primary">
              بازگشت به پلن‌ها
            </Link>
          )}
          <Link href="/home" className="btn-secondary">
            خانه
          </Link>
        </div>
      </section>
    </div>
  );
}
