"use client";

import { useCallback, useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { FormError } from "@/components/auth/FormFields";
import { listMyRefunds, requestRefund } from "@/lib/api/billing";
import {
  BillingError,
  formatFaDateTime,
  formatToman,
  REFUND_STATUS_LABELS,
  type PaymentReceipt,
  type RefundRequest,
} from "@/lib/billing/types";

const ACTIVE_STATUSES = new Set(["pending_review", "approved", "processing"]);

export function RefundPanel({ receipt }: { receipt: PaymentReceipt | null }) {
  const [refunds, setRefunds] = useState<RefundRequest[]>([]);
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setRefunds(await listMyRefunds());
    } catch {
      // Panel is supplementary; the billing page error surface stays primary.
      setRefunds([]);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => reload());
  }, [reload]);

  const hasActiveForReceipt = Boolean(
    receipt &&
      refunds.some(
        (refund) =>
          refund.paymentId === receipt.paymentId &&
          (ACTIVE_STATUSES.has(refund.status) || refund.status === "refunded"),
      ),
  );

  async function handleSubmit() {
    if (!receipt) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await requestRefund({ paymentId: receipt.paymentId, reason });
      setReason("");
      setConfirming(false);
      setNotice("درخواست استرداد ثبت شد و پس از بررسی پشتیبانی نتیجه به شما اعلام می‌شود.");
      await reload();
    } catch (err) {
      setError(
        err instanceof BillingError
          ? err.message
          : "ثبت درخواست استرداد ناموفق بود. دوباره تلاش کنید.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!receipt && refunds.length === 0) return null;

  return (
    <section
      className="mt-4 rounded-2xl border border-border/70 bg-surface/92 p-5 shadow-[var(--shadow-card)]"
      aria-label="استرداد پرداخت"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-primary-deep">استرداد پرداخت</p>
          <p className="mt-1 text-sm leading-7 text-muted-fg">
            تا ۷ روز پس از پرداخت موفق و در صورت استفاده نکردن از خدمات، می‌توانید
            درخواست استرداد ثبت کنید. پس از تأیید پشتیبانی، مبلغ کامل به حساب
            پرداخت‌کننده برمی‌گردد و اشتراک لغو می‌شود.
          </p>
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-soft text-primary-strong">
          <RotateCcw className="h-4 w-4" aria-hidden />
        </span>
      </div>

      {notice ? (
        <p role="status" className="mt-3 text-sm text-primary-deep">
          {notice}
        </p>
      ) : null}
      {error ? (
        <div className="mt-3">
          <FormError message={error} />
        </div>
      ) : null}

      {receipt && !hasActiveForReceipt ? (
        confirming ? (
          <form
            className="mt-4 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void handleSubmit();
            }}
          >
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-foreground">
                دلیل درخواست (اختیاری)
              </span>
              <textarea
                className="field-control min-h-20 w-full"
                value={reason}
                maxLength={500}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="btn-primary min-h-11 px-4 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                disabled={busy}
              >
                {busy ? "در حال ثبت…" : "ثبت درخواست استرداد"}
              </button>
              <button
                type="button"
                className="btn-secondary min-h-11 px-4 text-sm"
                onClick={() => setConfirming(false)}
              >
                انصراف
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            className="btn-secondary mt-4 min-h-11 px-4 text-sm"
            onClick={() => setConfirming(true)}
          >
            درخواست استرداد این پرداخت
          </button>
        )
      ) : null}

      {refunds.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {refunds.map((refund) => {
            const createdAt = formatFaDateTime(refund.createdAt);
            return (
              <li
                key={refund.id}
                className="rounded-xl border border-border/60 bg-soft/40 px-3.5 py-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    {formatToman(refund.amountToman)}
                  </span>
                  <span className="rounded-full border border-primary/30 bg-soft px-2.5 py-0.5 text-xs font-semibold text-primary-strong">
                    {REFUND_STATUS_LABELS[refund.status]}
                  </span>
                </div>
                {createdAt ? (
                  <p className="mt-1 text-xs text-muted-fg">ثبت در {createdAt}</p>
                ) : null}
                {refund.reviewReason ? (
                  <p className="mt-1 leading-6 text-muted-fg">
                    نتیجه بررسی: {refund.reviewReason}
                  </p>
                ) : null}
                {refund.gatewayRefundRef ? (
                  <p className="mt-1 break-all text-xs text-muted-fg">
                    کد مرجع استرداد درگاه:{" "}
                    <span dir="ltr" className="font-mono">
                      {refund.gatewayRefundRef}
                    </span>
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
