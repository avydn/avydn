export type PlanInterval = "monthly" | "yearly";

export type BillingPlan = {
  code: string;
  nameFa: string;
  interval: PlanInterval | null;
  amountToman: number;
  periodDays: number;
  dailyQuestionLimit: number;
};

export type EntitlementStatus = "free" | "active" | "expired";

export type BillingSubscription = {
  beneficiaryUserId: string;
  planCode: string;
  status: EntitlementStatus;
  startsAt: string | null;
  endsAt: string | null;
  dailyQuestionLimit: number;
  provider: string | null;
  expiringSoon?: boolean;
};

export type CheckoutResult = {
  paymentId: string;
  authority: string;
  paymentUrl: string;
  amountToman: number;
  planCode: string;
  provider: string;
};

// Concrete outcomes come from the backend result redirect. "unknown" is a
// client-side fallback for a missing/unrecognized result parameter; the API
// never emits it.
export type PaymentOutcome =
  | "paid"
  | "already_processed"
  | "cancelled"
  | "gateway_failed"
  | "missing_authority"
  | "not_found"
  | "unknown";

export type PaymentReceipt = {
  paymentId: string;
  planCode: string;
  planNameFa: string;
  amountToman: number;
  paidAt: string;
  authority: string;
  refId: string | null;
  provider: string;
};

export type PaymentComplete = {
  ok: boolean;
  alreadyProcessed: boolean;
  status: "paid" | "failed";
  // The API only sends concrete outcomes; "unknown" is resolved on the client.
  outcome?: Exclude<PaymentOutcome, "unknown">;
  paymentId: string;
  planCode: string;
  subscription: BillingSubscription | null;
  receipt?: PaymentReceipt | null;
};

export type RefundRequestStatus =
  | "pending_review"
  | "approved"
  | "rejected"
  | "processing"
  | "refunded"
  | "failed";

export type RefundRequest = {
  id: string;
  paymentId: string;
  subscriptionId: string | null;
  amountToman: number;
  reason: string | null;
  status: RefundRequestStatus;
  reviewReason: string | null;
  reviewedAt: string | null;
  gatewayRefundRef: string | null;
  createdAt: string;
  updatedAt: string;
};

export const REFUND_STATUS_LABELS: Record<RefundRequestStatus, string> = {
  pending_review: "در انتظار بررسی",
  approved: "تأیید شده",
  rejected: "رد شده",
  processing: "در حال انجام استرداد",
  refunded: "استرداد شده",
  failed: "ناموفق",
};

export class BillingError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "BillingError";
    this.code = code;
  }
}

export const PAID_DAILY_QUESTION_LIMIT = 50;

export function formatToman(amount: number): string {
  return `${new Intl.NumberFormat("fa-IR").format(amount)} تومان`;
}

export function formatFaDate(iso: string | null): string | null {
  if (!iso) return null;
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(iso));
}

export function formatFaDateTime(iso: string | null): string | null {
  if (!iso) return null;
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function intervalLabel(interval: PlanInterval | null): string {
  if (interval === "yearly") return "سالانه";
  if (interval === "monthly") return "ماهانه";
  return "";
}
