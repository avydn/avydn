"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, RefreshCw, X } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  approveRefund,
  listAdminRefunds,
  rejectRefund,
} from "@/lib/api/billing";
import {
  BillingError,
  formatFaDateTime,
  formatToman,
  REFUND_STATUS_LABELS,
  type RefundRequest,
} from "@/lib/billing/types";
import { DashboardPage, DashboardPanel, PageHero } from "@/components/dashboard/ui";

function messageOf(error: unknown, fallback: string): string {
  return error instanceof BillingError ? error.message : fallback;
}

export function AdminRefundsWorkspace() {
  const { user } = useAuth();
  const [refunds, setRefunds] = useState<RefundRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setRefunds(await listAdminRefunds());
      setError(null);
    } catch (err) {
      setError(messageOf(err, "بارگذاری درخواست‌های استرداد ناموفق بود. دوباره تلاش کنید."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role !== "platform_admin") return;
    void Promise.resolve().then(() => reload());
  }, [user, reload]);

  async function handleApprove(refund: RefundRequest) {
    setError(null);
    setNotice(null);
    setBusyId(refund.id);
    try {
      await approveRefund(refund.id);
      setNotice("استرداد انجام شد.");
      await reload();
    } catch (err) {
      setError(messageOf(err, "تأیید استرداد ناموفق بود. دوباره تلاش کنید."));
      await reload();
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(refund: RefundRequest) {
    const reason = (rejectReasons[refund.id] ?? "").trim();
    if (!reason) {
      setError("برای رد درخواست، دلیل را وارد کنید.");
      return;
    }
    setError(null);
    setNotice(null);
    setBusyId(refund.id);
    try {
      await rejectRefund(refund.id, reason);
      setNotice("درخواست رد شد.");
      await reload();
    } catch (err) {
      setError(messageOf(err, "رد درخواست استرداد ناموفق بود. دوباره تلاش کنید."));
      await reload();
    } finally {
      setBusyId(null);
    }
  }

  if (user && user.role !== "platform_admin") {
    return (
      <DashboardPage>
        <DashboardPanel>
          <p className="text-sm text-muted-fg">
            بررسی درخواست‌های استرداد فقط برای مدیر پلتفرم در دسترس است.
          </p>
        </DashboardPanel>
      </DashboardPage>
    );
  }

  return (
    <DashboardPage>
      <PageHero
        kicker="پشتیبانی"
        title="درخواست‌های استرداد"
        description="پس از تأیید، استرداد کامل از طریق زرین‌پال اجرا و اشتراک لغو می‌شود. رد درخواست نیازمند دلیل است."
        meta={
          <button
            type="button"
            className="btn-secondary btn-compact inline-flex items-center gap-1.5"
            onClick={() => void reload()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            به‌روزرسانی
          </button>
        }
      />

      {error ? (
        <ErrorState message={error} onRetry={() => void reload()} className="mt-3" />
      ) : null}
      {notice ? (
        <p role="status" className="mt-3 text-sm text-primary-deep">
          {notice}
        </p>
      ) : null}

      {loading ? (
        <p className="mt-4 text-sm text-muted-fg">در حال بارگذاری…</p>
      ) : refunds.length === 0 ? (
        <DashboardPanel padding="p-8" className="mt-4 text-center">
          <p className="text-sm text-muted-fg">درخواستی برای نمایش وجود ندارد.</p>
        </DashboardPanel>
      ) : (
        <ul className="mt-4 space-y-3">
          {refunds.map((refund) => {
            const createdAt = formatFaDateTime(refund.createdAt);
            const pending = refund.status === "pending_review";
            const busy = busyId === refund.id;
            return (
              <li
                key={refund.id}
                className="rounded-2xl border border-border/70 bg-surface/92 p-5 shadow-[var(--shadow-card)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-extrabold text-foreground">
                    {formatToman(refund.amountToman)}
                  </p>
                  <span className="rounded-full border border-primary/30 bg-soft px-2.5 py-0.5 text-xs font-semibold text-primary-deep">
                    {REFUND_STATUS_LABELS[refund.status]}
                  </span>
                </div>
                <dl className="mt-2 space-y-1 text-sm text-muted-fg">
                  {createdAt ? <p>ثبت در {createdAt}</p> : null}
                  {refund.reason ? <p>دلیل پرداخت‌کننده: {refund.reason}</p> : null}
                  {refund.reviewReason ? (
                    <p>دلیل بررسی: {refund.reviewReason}</p>
                  ) : null}
                  {refund.gatewayRefundRef ? (
                    <p className="break-all">
                      کد مرجع استرداد:{" "}
                      <span dir="ltr" className="font-mono text-xs">
                        {refund.gatewayRefundRef}
                      </span>
                    </p>
                  ) : null}
                  <p className="break-all text-xs">
                    شناسه پرداخت:{" "}
                    <span dir="ltr" className="font-mono">
                      {refund.paymentId}
                    </span>
                  </p>
                </dl>

                {pending ? (
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn-primary inline-flex min-h-10 items-center gap-1.5 px-4 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                        disabled={busy}
                        onClick={() => void handleApprove(refund)}
                      >
                        <Check className="h-4 w-4" aria-hidden />
                        {busy ? "در حال انجام…" : "تأیید و استرداد"}
                      </button>
                    </div>
                    <label className="block">
                      <span className="mb-1.5 block text-sm font-semibold text-foreground">
                        دلیل رد (الزامی برای رد)
                      </span>
                      <textarea
                        className="field-control min-h-16 w-full"
                        value={rejectReasons[refund.id] ?? ""}
                        maxLength={500}
                        onChange={(event) =>
                          setRejectReasons((prev) => ({
                            ...prev,
                            [refund.id]: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="btn-secondary inline-flex min-h-10 items-center gap-1.5 px-4 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={busy}
                      onClick={() => void handleReject(refund)}
                    >
                      <X className="h-4 w-4" aria-hidden />
                      رد درخواست
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </DashboardPage>
  );
}
