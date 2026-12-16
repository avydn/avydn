import { api, getApiErrorCode, getApiErrorMessage } from "@/lib/api/client";
import { readSession } from "@/lib/auth/storage";
import {
  BillingError,
  type BillingPlan,
  type BillingSubscription,
  type CheckoutResult,
  type PaymentComplete,
  type PaymentReceipt,
  type RefundRequest,
} from "@/lib/billing/types";

function requireSession() {
  const session = readSession();
  if (!session) {
    throw new BillingError("UNAUTHORIZED", "لطفاً دوباره وارد شوید.");
  }
  return session;
}

const BILLING_ERROR_MESSAGES: Record<string, string> = {
  EMAIL_NOT_VERIFIED:
    "ابتدا ایمیل حساب را تأیید کنید. تا آن زمان خرید اشتراک ممکن نیست.",
  TERMS_NOT_ACCEPTED:
    "برای پرداخت باید قوانین استفاده و حریم خصوصی را بپذیرید.",
  REFUND_NOT_ELIGIBLE:
    "این پرداخت شرایط استرداد ندارد (فقط تا ۷ روز پس از پرداخت موفق و در صورت عدم استفاده از خدمات).",
  CONFLICT: "برای این پرداخت درخواست استرداد فعالی وجود دارد.",
};

function toBillingError(error: unknown, fallback: string): BillingError {
  if (error instanceof BillingError) return error;
  const code = getApiErrorCode(error) ?? "VALIDATION";
  const message =
    BILLING_ERROR_MESSAGES[code] ?? getApiErrorMessage(error) ?? fallback;
  return new BillingError(code, message);
}

export async function listPlans(): Promise<BillingPlan[]> {
  requireSession();
  try {
    const { data } = await api.get<BillingPlan[]>("/billing/plans");
    return data;
  } catch (error) {
    throw toBillingError(error, "بارگذاری پلن‌ها ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getSubscription(
  studentId?: string,
): Promise<BillingSubscription> {
  requireSession();
  try {
    const { data } = await api.get<BillingSubscription>("/billing/subscription", {
      params: studentId ? { studentId } : undefined,
    });
    return data;
  } catch (error) {
    throw toBillingError(error, "دریافت وضعیت اشتراک ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function startCheckout(input: {
  planCode: string;
  studentId?: string;
  acceptedTerms: boolean;
}): Promise<CheckoutResult> {
  requireSession();
  try {
    const { data } = await api.post<CheckoutResult>("/billing/checkout", {
      planCode: input.planCode,
      studentId: input.studentId,
      acceptedTerms: input.acceptedTerms,
    });
    return data;
  } catch (error) {
    throw toBillingError(error, "شروع پرداخت ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getReceipt(
  studentId?: string,
): Promise<PaymentReceipt | null> {
  requireSession();
  try {
    const { data } = await api.get<{ receipt: PaymentReceipt | null }>(
      "/billing/receipt",
      { params: studentId ? { studentId } : undefined },
    );
    return data.receipt;
  } catch (error) {
    throw toBillingError(error, "دریافت رسید پرداخت ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function requestRefund(input: {
  paymentId: string;
  reason?: string;
}): Promise<RefundRequest> {
  requireSession();
  try {
    const { data } = await api.post<RefundRequest>("/billing/refunds", {
      paymentId: input.paymentId,
      ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
      idempotencyKey:
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `refund-${Date.now()}`,
    });
    return data;
  } catch (error) {
    throw toBillingError(error, "ثبت درخواست استرداد ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function listMyRefunds(): Promise<RefundRequest[]> {
  requireSession();
  try {
    const { data } = await api.get<RefundRequest[]>("/billing/refunds");
    return data;
  } catch (error) {
    throw toBillingError(error, "دریافت درخواست‌های استرداد ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function listAdminRefunds(): Promise<RefundRequest[]> {
  requireSession();
  try {
    const { data } = await api.get<RefundRequest[]>("/billing/admin/refunds");
    return data;
  } catch (error) {
    throw toBillingError(error, "دریافت درخواست‌های استرداد ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function approveRefund(
  refundId: string,
): Promise<RefundRequest> {
  requireSession();
  try {
    const { data } = await api.post<RefundRequest>(
      `/billing/admin/refunds/${refundId}/approve`,
      {},
    );
    return data;
  } catch (error) {
    throw toBillingError(error, "تأیید استرداد ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function rejectRefund(
  refundId: string,
  reason: string,
): Promise<RefundRequest> {
  requireSession();
  try {
    const { data } = await api.post<RefundRequest>(
      `/billing/admin/refunds/${refundId}/reject`,
      { reason },
    );
    return data;
  } catch (error) {
    throw toBillingError(error, "رد درخواست استرداد ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function completeSandbox(input: {
  paymentId?: string;
  authority?: string;
}): Promise<PaymentComplete> {
  requireSession();
  try {
    const { data } = await api.post<PaymentComplete>(
      "/billing/sandbox/complete",
      input,
    );
    return data;
  } catch (error) {
    throw toBillingError(error, "تکمیل پرداخت آزمایشی ناموفق بود. دوباره تلاش کنید.");
  }
}
