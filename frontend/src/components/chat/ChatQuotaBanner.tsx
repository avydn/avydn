"use client";

import Link from "next/link";
import { AlertCircle } from "lucide-react";
import type { ChatErrorCode, DailyUsage } from "@/lib/chat/types";
import {
  resolveQuotaBannerState,
  type QuotaBannerKind,
} from "@/lib/chat/quota-banner";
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
  const { quota, showError } = resolveQuotaBannerState({
    usage,
    error,
    errorCode,
  });

  // Independent banner parts (#193): the turn error always comes first so a
  // quota notice can never push it (or its retry) out of sight.
  return (
    <>
      {showError && error ? (
        <TurnErrorNotice message={error} onRetry={onRetry} />
      ) : null}
      {quota ? (
        <QuotaNotice
          kind={quota}
          usage={usage}
          endsLabel={formatFaDate(usage?.endsAt ?? null)}
        />
      ) : null}
    </>
  );
}

/** Quota state is advisory context, so it is announced politely (#127). */
function QuotaNotice({
  kind,
  usage,
  endsLabel,
}: {
  kind: QuotaBannerKind;
  usage: DailyUsage | null;
  endsLabel: string | null;
}) {
  if (kind === "expired") {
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
            <Link href="/billing?from=chat" className="btn-primary mt-3 min-h-11 px-4 text-sm">
              تمدید اشتراک
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (kind === "expiringSoon") {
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
            <Link href="/billing?from=chat" className="btn-primary mt-3 min-h-11 px-4 text-sm">
              تمدید اشتراک
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (kind === "dailyLimitFree") {
    const limit = usage?.limit ?? 10;
    return (
      <div
        className="mx-4 mt-3 rounded-2xl border border-warning/30 bg-warning-soft px-4 py-3 sm:mx-6"
        role="status"
      >
        <div className="flex items-start gap-2 text-sm text-foreground">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning-deep" aria-hidden />
          <div>
            <p className="font-semibold">سهمیه رایگان امروز تمام شد</p>
            <p className="mt-1 leading-7 text-muted-fg">
              پلن رایگان {toFaDigits(limit)} سوال در روز است. با اشتراک دانش‌آموز تا{" "}
              {toFaDigits(PAID_DAILY_QUESTION_LIMIT)} سوال در روز می‌توانید همان امروز ادامه دهید.
            </p>
            <Link href="/billing?from=chat" className="btn-primary mt-3 min-h-11 px-4 text-sm">
              ارتقا اشتراک
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Paid user at the daily cap (#193 review): the notice keeps the same
  // renewal path as the expired/expiring notices instead of being a dead end.
  return (
    <div
      className="mx-4 mt-3 rounded-2xl border border-warning/30 bg-warning-soft px-4 py-3 sm:mx-6"
      role="status"
    >
      <div className="flex items-start gap-2 text-sm text-foreground">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning-deep" aria-hidden />
        <div>
          <p className="font-semibold">سهمیه امروز تمام شد</p>
          <p className="mt-1 leading-7 text-muted-fg">
            {usage ? toFaDigits(usage.limit) : "…"} سوال امروز مصرف شد. فردا دوباره شارژ می‌شود.
          </p>
          <Link href="/billing?from=chat" className="btn-primary mt-3 min-h-11 px-4 text-sm">
            تمدید اشتراک
          </Link>
        </div>
      </div>
    </div>
  );
}

/** Turn failures stay assertive and keep their retry action (#127). */
function TurnErrorNotice({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      className="mx-4 mt-3 flex items-start gap-2 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-foreground sm:mx-6"
      role="alert"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger-deep" aria-hidden />
      <div className="flex flex-wrap items-center gap-3">
        <p>{message}</p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="btn-secondary min-h-11 px-4 text-sm"
          >
            تلاش دوباره
          </button>
        ) : null}
      </div>
    </div>
  );
}
