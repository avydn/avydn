import {
  formatFaDateTime,
  formatToman,
  type PaymentReceipt,
} from "@/lib/billing/types";

export function PaymentReceiptCard({
  receipt,
  className = "",
}: {
  receipt: PaymentReceipt;
  className?: string;
}) {
  const paidAt = formatFaDateTime(receipt.paidAt);

  return (
    <section
      className={`rounded-2xl border border-primary/25 bg-soft/50 p-5 text-right ${className}`}
      aria-label="رسید پرداخت"
    >
      <p className="text-xs font-semibold text-primary-deep">رسید پرداخت</p>
      <dl className="mt-3 space-y-2 text-sm">
        <ReceiptRow label="مبلغ" value={formatToman(receipt.amountToman)} />
        <ReceiptRow label="پلن" value={receipt.planNameFa} />
        {paidAt ? <ReceiptRow label="تاریخ" value={paidAt} /> : null}
        <ReceiptRow
          label="شماره پیگیری درگاه"
          value={receipt.authority}
          mono
        />
        <ReceiptRow
          label="کد مرجع زرین‌پال"
          value={receipt.refId ?? "—"}
          mono
        />
      </dl>
    </section>
  );
}

function ReceiptRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0 text-muted-fg">{label}</dt>
      <dd
        className={`min-w-0 font-semibold text-foreground ${
          mono ? "break-all text-left font-mono text-xs" : ""
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
