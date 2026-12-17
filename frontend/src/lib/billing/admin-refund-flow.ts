import { formatFaDateTime, formatToman, type RefundRequest } from "./types";

export const REJECT_REASON_REQUIRED = "برای رد درخواست، دلیل را وارد کنید.";

/** The refund action waiting for the admin to confirm it in a dialog. */
export type AdminRefundPending =
  | { action: "approve"; refund: RefundRequest }
  | { action: "reject"; refund: RefundRequest; reason: string };

export type AdminRefundRejectPending = Extract<
  AdminRefundPending,
  { action: "reject" }
>;

/** The server call a confirmed dialog produces. */
export type AdminRefundCommand =
  | { type: "approve"; refundId: string }
  | { type: "reject"; refundId: string; reason: string };

/** Opens the approve confirmation; nothing is sent to the server yet. */
export function approvePending(refund: RefundRequest): AdminRefundPending {
  return { action: "approve", refund };
}

/**
 * Opens the reject confirmation only when a reason is provided. Without one
 * the page keeps showing its existing validation error, no dialog opens and
 * therefore no request can be sent.
 */
export function rejectPending(
  refund: RefundRequest,
  rawReason: string | undefined,
): { pending: AdminRefundRejectPending } | { error: string } {
  const reason = (rawReason ?? "").trim();
  if (!reason) return { error: REJECT_REASON_REQUIRED };
  return { pending: { action: "reject", refund, reason } };
}

/**
 * The command produced by confirming the open dialog. `null` while nothing is
 * pending (initial state or after cancel) means the UI must not call the API.
 */
export function refundCommand(
  pending: AdminRefundPending | null,
): AdminRefundCommand | null {
  if (!pending) return null;
  return pending.action === "approve"
    ? { type: "approve", refundId: pending.refund.id }
    : { type: "reject", refundId: pending.refund.id, reason: pending.reason };
}

export function approveConfirmDescription(refund: RefundRequest): string {
  const createdAt = formatFaDateTime(refund.createdAt);
  const when = createdAt ? ` (ثبت‌شده در ${createdAt})` : "";
  return `استرداد ${formatToman(refund.amountToman)}${when} تأیید و اجرا شود؟ این اقدام برگشت‌ناپذیر است: مبلغ از درگاه به پرداخت‌کننده برمی‌گردد و اشتراک کاربر لغو می‌شود.`;
}

export function rejectConfirmDescription(
  pending: AdminRefundRejectPending,
): string {
  return `درخواست استرداد ${formatToman(pending.refund.amountToman)} با دلیل «${pending.reason}» رد شود؟ این اقدام برگشت‌ناپذیر است و پس از آن این درخواست دیگر قابل تأیید نیست.`;
}
