"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, CreditCard, Sparkles } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import {
  completeSandbox,
  getReceipt,
  getSubscription,
  listPlans,
  startCheckout,
} from "@/lib/api/billing";
import {
  childrenFallbackVisible,
  loadMyChildren,
} from "@/lib/profile/children-load";
import { toFaDigits } from "@/lib/calendar/jalali";
import {
  BillingError,
  formatFaDate,
  formatToman,
  intervalLabel,
  PAID_DAILY_QUESTION_LIMIT,
  type BillingPlan,
  type BillingSubscription,
  type PaymentReceipt,
} from "@/lib/billing/types";
import type { User } from "@/lib/auth/types";
import { ConsentCheckbox } from "@/components/auth/FormFields";
import { ErrorState } from "@/components/ui/ErrorState";
import { LegalInlineLinks } from "@/components/legal/LegalLinks";
import { PaymentReceiptCard } from "@/components/billing/PaymentReceiptCard";
import { RefundPanel } from "@/components/billing/RefundPanel";
import { DashboardPage, DashboardPanel, PageHero } from "@/components/dashboard/ui";

export function BillingWorkspace() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromChat = searchParams.get("from") === "chat";

  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [subscription, setSubscription] = useState<BillingSubscription | null>(
    null,
  );
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);
  const [children, setChildren] = useState<User[]>([]);
  const [childrenReady, setChildrenReady] = useState(false);
  const [childrenError, setChildrenError] = useState<string | null>(null);
  const [studentId, setStudentId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const isParent = user?.role === "parent";
  const canCheckout = user?.emailVerified !== false;

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    (async () => {
      let keepLoading = false;
      try {
        setLoading(true);
        setError(null);
        setChildrenError(null);
        if (user.role === "parent") {
          const result = await loadMyChildren();
          if (cancelled) return;
          setChildrenReady(true);
          if (result.status === "error") {
            setChildrenError(result.message);
            return;
          }
          const nextChildren = result.children;
          setChildren(nextChildren);
          const selected =
            studentId && nextChildren.some((child) => child.id === studentId)
              ? studentId
              : (nextChildren[0]?.id ?? "");
          if (selected !== studentId) {
            keepLoading = true;
            setStudentId(selected);
            return;
          }
          if (!selected) {
            setPlans(await listPlans());
            if (!cancelled) {
              setSubscription(null);
              setReceipt(null);
            }
            return;
          }
          const [nextPlans, nextSubscription, nextReceipt] = await Promise.all([
            listPlans(),
            getSubscription(selected),
            getReceipt(selected),
          ]);
          if (cancelled) return;
          setPlans(nextPlans);
          setSubscription(nextSubscription);
          setReceipt(nextReceipt);
          return;
        }

        const [nextPlans, nextSubscription, nextReceipt] = await Promise.all([
          listPlans(),
          getSubscription(),
          getReceipt(),
        ]);
        if (cancelled) return;
        setPlans(nextPlans);
        setSubscription(nextSubscription);
        setReceipt(nextReceipt);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof BillingError
              ? err.message
              : "بارگذاری اشتراک ناموفق بود. دوباره تلاش کنید.",
          );
        }
      } finally {
        if (!cancelled && !keepLoading) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, studentId, reloadKey]);

  const active = subscription?.status === "active";
  const expired = subscription?.status === "expired";
  const expiringSoon = Boolean(subscription?.expiringSoon);
  const endsLabel = formatFaDate(subscription?.endsAt ?? null);

  const intro = useMemo(() => {
    if (isParent) {
      return "اشتراک برای فرزند لینک‌شده فعال می‌شود. پلن دانش‌آموز سقف پرسش روزانه را از ۱۰ به ۵۰ می‌رساند.";
    }
    return "پلن رایگان ۱۰ سوال در روز است. با اشتراک دانش‌آموز تا ۵۰ سوال در روز همان امروز ادامه دهید.";
  }, [isParent]);

  async function handleCheckout(plan: BillingPlan) {
    if (!user) return;
    if (user.emailVerified === false) {
      setError(
        "ابتدا ایمیل حساب را تأیید کنید. تا آن زمان خرید اشتراک ممکن نیست.",
      );
      return;
    }
    if (isParent && !studentId) {
      setError("ابتدا یک فرزند را انتخاب کنید.");
      return;
    }
    if (!acceptedTerms) {
      setError("برای پرداخت باید قوانین استفاده و حریم خصوصی را بپذیرید.");
      return;
    }
    setError(null);
    setPendingCode(plan.code);
    try {
      const checkout = await startCheckout({
        planCode: plan.code,
        studentId: isParent ? studentId : undefined,
        acceptedTerms,
      });
      if (checkout.provider === "fake") {
        const completed = await completeSandbox({
          paymentId: checkout.paymentId,
        });
        const params = new URLSearchParams({
          status: completed.status,
          outcome:
            completed.outcome ??
            (completed.alreadyProcessed ? "already_processed" : completed.status),
          planCode: completed.planCode,
        });
        if (fromChat) params.set("from", "chat");
        if (isParent && studentId) params.set("studentId", studentId);
        router.push(`/billing/result?${params.toString()}`);
        return;
      }
      window.location.assign(checkout.paymentUrl);
    } catch (err) {
      setError(err instanceof BillingError ? err.message : "پرداخت ناموفق بود. دوباره تلاش کنید.");
    } finally {
      setPendingCode(null);
    }
  }

  if (!user) return null;

  if (loading) {
    return (
      <DashboardPage>
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3">
          <div
            className="h-10 w-10 animate-spin rounded-full border-2 border-soft border-t-primary"
            role="status"
            aria-label="در حال بارگذاری اشتراک"
          />
          <p className="text-sm text-muted-fg">در حال آماده‌سازی پلن‌ها…</p>
        </div>
      </DashboardPage>
    );
  }

  if (
    isParent &&
    childrenFallbackVisible({
      error: childrenError,
      ready: childrenReady,
      count: children.length,
    })
  ) {
    return (
      <BillingChildrenFallback
        error={childrenError}
        ready={childrenReady}
        count={children.length}
        onRetry={() => setReloadKey((key) => key + 1)}
      />
    );
  }

  return (
    <DashboardPage>
      <PageHero
        kicker="اشتراک دانش‌آموز"
        title="ارتقا سهمیه معلم هوشمند"
        description={intro}
        meta={
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {active && endsLabel ? (
              <p className="inline-flex rounded-xl border border-primary/30 bg-soft/60 px-3 py-1.5 text-xs font-semibold text-primary-deep">
                اشتراک فعال تا {endsLabel} · {subscription ? toFaDigits(subscription.dailyQuestionLimit) : ""} سوال در روز
              </p>
            ) : expired && endsLabel ? (
              <p className="inline-flex rounded-xl border border-warning/30 bg-warning-soft px-3 py-1.5 text-xs font-semibold text-warning-deep">
                اشتراک در {endsLabel} تمام شد · الان ۱۰ سوال در روز
              </p>
            ) : (
              <p className="text-xs text-muted-fg">الان روی پلن رایگان هستید: ۱۰ سوال در روز.</p>
            )}
            {isParent && children.length > 0 ? (
              <label className="flex items-center gap-2 text-sm">
                <span className="font-semibold text-muted-fg">فرزند</span>
                <select
                  className="field-control min-h-11 w-48"
                  value={studentId}
                  onChange={(event) => setStudentId(event.target.value)}
                >
                  {children.map((child) => (
                    <option key={child.id} value={child.id}>
                      {child.profile.fullName || "دانش‌آموز"}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        }
      />

      {user.emailVerified === false ? (
        <p className="mt-3 rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-3 text-sm leading-7 text-warning-deep">
          تا تأیید ایمیل، پلن رایگان در دسترس است و خرید اشتراک ممکن نیست.{" "}
          <Link href="/verify-email" className="font-semibold underline">
            تأیید ایمیل
          </Link>
        </p>
      ) : null}

      {error ? (
        <ErrorState
          message={error}
          onRetry={() => setReloadKey((key) => key + 1)}
          className="mt-3"
        />
      ) : null}

      {expired ? (
        <p className="mt-3 rounded-xl border border-accent/30 bg-accent/10 px-3.5 py-3 text-sm leading-7">
          اشتراک تمام شده و سهمیه چت الان ۱۰ سوال در روز است. با تمدید همان امروز به ۵۰ سوال برمی‌گردید.
        </p>
      ) : null}

      {expiringSoon && endsLabel ? (
        <p className="mt-3 rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-3 text-sm leading-7 text-warning-deep">
          اشتراک تا {endsLabel} اعتبار دارد. بعد از آن سهمیه به ۱۰ سوال در روز برمی‌گردد. از همین صفحه تمدید کنید.
        </p>
      ) : null}

      {receipt ? (
        <PaymentReceiptCard receipt={receipt} className="mt-4" />
      ) : null}

      <RefundPanel receipt={receipt} />

      <div className="mt-4 rounded-xl border border-border/70 bg-soft/30 px-3.5 py-3">
        <ConsentCheckbox checked={acceptedTerms} onChange={setAcceptedTerms}>
          <LegalInlineLinks /> را می‌پذیرم و پرداخت را ادامه می‌دهم.
        </ConsentCheckbox>
      </div>

      <ul className="mt-4 grid gap-3 lg:grid-cols-2">
        {plans.map((plan) => {
          const current = active && subscription?.planCode === plan.code;
          const pending = pendingCode === plan.code;
          return (
            <li
              key={plan.code}
              className="flex h-full flex-col rounded-2xl border border-border/70 bg-surface/92 p-5 shadow-[var(--shadow-card)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold text-primary-deep">
                    {intervalLabel(plan.interval)}
                  </p>
                  <h2 className="mt-0.5 text-lg font-extrabold">{plan.nameFa}</h2>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-soft text-primary-strong">
                  {plan.interval === "yearly" ? (
                    <Sparkles className="h-4 w-4" aria-hidden />
                  ) : (
                    <CreditCard className="h-4 w-4" aria-hidden />
                  )}
                </span>
              </div>
              <p className="mt-3 text-2xl font-extrabold text-primary-deep">
                {formatToman(plan.amountToman)}
              </p>
              <ul className="mt-3 flex-1 space-y-2 text-sm leading-6 text-muted-fg">
                <li className="flex items-start gap-2">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-primary-deep" aria-hidden />
                  {toFaDigits(plan.dailyQuestionLimit)} سوال در روز با معلم هوشمند
                  {plan.dailyQuestionLimit === PAID_DAILY_QUESTION_LIMIT
                    ? " (۵ برابر پلن رایگان)"
                    : ""}
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-primary-deep" aria-hidden />
                  پس از پرداخت، سهمیه همان روز افزایش می‌یابد
                </li>
              </ul>
              <button
                type="button"
                className="btn-primary mt-5 w-full disabled:cursor-not-allowed disabled:opacity-60"
                disabled={Boolean(pendingCode) || !canCheckout || !acceptedTerms}
                onClick={() => void handleCheckout(plan)}
              >
                {pending
                  ? "در حال انتقال…"
                  : !canCheckout
                    ? "ابتدا ایمیل را تأیید کنید"
                    : !acceptedTerms
                      ? "ابتدا قوانین را بپذیرید"
                      : current || expired
                        ? "تمدید اشتراک"
                        : "پرداخت و فعال‌سازی"}
              </button>
            </li>
          );
        })}
      </ul>

      <p className="mt-5 text-center text-sm text-muted-fg">
        <Link href={fromChat ? "/chat" : "/home"} className="font-semibold text-primary-deep hover:underline">
          {fromChat ? "بازگشت به گفتگو" : "بازگشت به خانه"}
        </Link>
      </p>
    </DashboardPage>
  );
}

type BillingChildrenFallbackProps = {
  error: string | null;
  ready: boolean;
  count: number;
  onRetry: () => void;
};

/**
 * Parent gate for the children list (#248): a failed /me/children request
 * shows its error with a retry, and the "no child connected" panel only
 * appears after a successful empty response.
 */
export function BillingChildrenFallback({
  error,
  ready,
  count,
  onRetry,
}: BillingChildrenFallbackProps) {
  if (!childrenFallbackVisible({ error, ready, count })) return null;

  return (
    <DashboardPage>
      <DashboardPanel
        padding="p-8"
        className={`mx-auto max-w-lg ${error ? "" : "text-center"}`}
      >
        {error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : (
          <>
            <p className="font-bold text-foreground">هنوز فرزندی به حساب شما متصل نیست.</p>
            <p className="mt-2 text-sm leading-7 text-muted-fg">
              کد دعوت دانش‌آموز را در پروفایل وارد کنید تا بتوانید اشتراک را برای او فعال کنید.
            </p>
            <Link href="/profile" className="btn-primary mt-5 inline-flex">
              پروفایل و کد دعوت
            </Link>
          </>
        )}
      </DashboardPanel>
    </DashboardPage>
  );
}
