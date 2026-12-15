import { api, getApiErrorCode, getApiErrorMessage } from "@/lib/api/client";
import { readSession } from "@/lib/auth/storage";
import {
  BillingError,
  type BillingPlan,
  type BillingSubscription,
  type CheckoutResult,
  type PaymentComplete,
  type PaymentReceipt,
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
    throw toBillingError(error, "بارگذاری پلن‌ها ناموفق بود.");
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
    throw toBillingError(error, "دریافت وضعیت اشتراک ناموفق بود.");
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
    throw toBillingError(error, "شروع پرداخت ناموفق بود.");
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
    throw toBillingError(error, "دریافت رسید پرداخت ناموفق بود.");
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
    throw toBillingError(error, "تکمیل پرداخت آزمایشی ناموفق بود.");
  }
}
