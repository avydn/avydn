"use client";

import Link from "next/link";
import { AlertCircle } from "lucide-react";
import {
  isFreeQuota,
  type ChatErrorCode,
  type DailyUsage,
} from "@/lib/chat/types";
import { formatFaDate, PAID_DAILY_QUESTION_LIMIT } from "@/lib/billing/types";
import { toFaDigits } from "@/lib/calendar/jalali";

type ChatQuotaBannerProps = {
  usage: DailyUsage | null;
  error: string | null;
  errorCode: ChatErrorCode | null;
  /** Resends the failed chat turn (#38); rendered only on generic errors. */
  onRetry?: () => void;
};

export function ChatQuotaBanner({
  usage,
  error,
  errorCode,
  onRetry,
}: ChatQuotaBannerProps) {
  const limitReached = Boolean(usage && usage.used >= usage.limit);
  const dailyLimit = errorCode === "DAILY_LIMIT" || limitReached;
  const free = isFreeQuota(usage);
  const endsLabel = formatFaDate(usage?.endsAt ?? null);

  if (usage?.status === "expired") {
    return (
      <div
        className="mx-4 mt-3 rounded-2xl border border-warning/30 bg-warning-soft px-4 py-3 sm:mx-6"
        role="status"
      >
        <div className="flex items-start gap-2 text-sm text-foreground">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning-deep" aria-hidden />
          <div>
            <p className="font-semibold">اشتراک تمام شد</p>
            <p className="mt-1 leading-7 text-muted-fg">
              سهمیه امروز ۱۰ سوال است. با تمدید تا {toFaDigits(PAID_DAILY_QUESTION_LIMIT)} سوال در روز برمی‌گردد.
            </p>
            <Link href="/billing?from=chat" className="btn-primary mt-3 min-h-10 px-4 text-sm">
              تمدید اشتراک
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (usage?.expiringSoon) {
    return (
      <div
        className="mx-4 mt-3 rounded-2xl border border-warning/30 bg-warning-soft px-4 py-3 sm:mx-6"
        role="status"
      >
        <div className="flex items-start gap-2 text-sm text-foreground">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning-deep" aria-hidden />
          <div>
            <p className="font-semibold">اشتراک به‌زودی تمام می‌شود</p>
            <p className="mt-1 leading-7 text-muted-fg">
              اعتبار تا {endsLabel ?? "چند روز دیگر"} است. بعد از آن سهمیه به ۱۰ سوال در روز برمی‌گردد.
            </p>
            <Link href="/billing?from=chat" className="btn-primary mt-3 min-h-10 px-4 text-sm">
              تمدید اشتراک
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (dailyLimit && free) {
    const limit = usage?.limit ?? 10;
    return (
      <div
        className="mx-4 mt-3 rounded-2xl border border-warning/30 bg-warning-soft px-4 py-3 sm:mx-6"
        role="alert"
      >
        <div className="flex items-start gap-2 text-sm text-foreground">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning-deep" aria-hidden />
          <div>
            <p className="font-semibold">سهمیه رایگان امروز تمام شد</p>
            <p className="mt-1 leading-7 text-muted-fg">
              پلن رایگان {toFaDigits(limit)} سوال در روز است. با اشتراک دانش‌آموز تا{" "}
              {toFaDigits(PAID_DAILY_QUESTION_LIMIT)} سوال در روز می‌توانید همان امروز ادامه دهید.
            </p>
            <Link href="/billing?from=chat" className="btn-primary mt-3 min-h-10 px-4 text-sm">
              ارتقا اشتراک
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (dailyLimit && !free) {
    return (
      <div
        className="mx-4 mt-3 flex items-start gap-2 rounded-2xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-foreground sm:mx-6"
        role="alert"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning-deep" aria-hidden />
        <p>
          سهمیه امروز تمام شد ({usage ? toFaDigits(usage.limit) : "…"} سوال). فردا دوباره تلاش کنید.
        </p>
      </div>
    );
  }

  if (!error) return null;

  return (
    <div
      className="mx-4 mt-3 flex items-start gap-2 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-foreground sm:mx-6"
      role="alert"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger-deep" aria-hidden />
      <div className="flex flex-wrap items-center gap-3">
        <p>{error}</p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="btn-secondary min-h-10 px-4 text-sm"
          >
            تلاش دوباره
          </button>
        ) : null}
      </div>
    </div>
  );
}
