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

/** The API surface the confirmed command is allowed to reach. */
export type AdminRefundApi = {
  approve: (refundId: string) => Promise<unknown>;
  reject: (refundId: string, reason: string) => Promise<unknown>;
};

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

/**
 * Executes the confirmed command exactly once. A `null` command (no dialog
 * confirmed) never touches the API; a rejection propagates unchanged so the
 * page shows its error without retrying behind the admin's back.
 */
export async function executeRefundCommand(
  command: AdminRefundCommand | null,
  api: AdminRefundApi,
): Promise<"approve" | "reject" | null> {
  if (!command) return null;
  if (command.type === "approve") {
    await api.approve(command.refundId);
    return "approve";
  }
  await api.reject(command.refundId, command.reason);
  return "reject";
}

export const REFUND_APPROVED_NOTICE = "استرداد انجام شد.";
export const REFUND_REJECTED_NOTICE = "درخواست رد شد.";

export type AdminRefundSettleDeps = AdminRefundApi & {
  /** Reloads the queue; a successful reload clears the page error. */
  reload: () => Promise<void>;
  setError: (message: string | null) => void;
  setNotice: (message: string | null) => void;
  /** Turns a failed approve/reject into the message shown to the admin. */
  failureMessage: (error: unknown, type: AdminRefundCommand["type"]) => string;
};

/**
 * Runs the confirmed command exactly once and leaves the page feedback in the
 * right order. On failure the queue reloads BEFORE the failure message is set:
 * a successful reload clears the page error, so setting the message first
 * would hide it. Returns `null` without touching anything when no dialog was
 * confirmed.
 */
export async function settleRefundCommand(
  command: AdminRefundCommand | null,
  deps: AdminRefundSettleDeps,
): Promise<boolean | null> {
  if (!command) return null;
  deps.setError(null);
  deps.setNotice(null);
  try {
    await executeRefundCommand(command, deps);
    deps.setNotice(
      command.type === "approve"
        ? REFUND_APPROVED_NOTICE
        : REFUND_REJECTED_NOTICE,
    );
    await deps.reload();
    return true;
  } catch (err) {
    const message = deps.failureMessage(err, command.type);
    await deps.reload();
    deps.setError(message);
    return false;
  }
}

const LTR_ISOLATE_START = "\u2066"; // LEFT-TO-RIGHT ISOLATE
const LTR_ISOLATE_END = "\u2069"; // POP DIRECTIONAL ISOLATE

/**
 * Wraps a left-to-right identifier so it keeps its character order inside RTL
 * Persian copy, matching the `dir="ltr"` isolation used in the queue list.
 */
export function isolateLtr(value: string): string {
  return `${LTR_ISOLATE_START}${value}${LTR_ISOLATE_END}`;
}

export function approveConfirmDescription(refund: RefundRequest): string {
  const createdAt = formatFaDateTime(refund.createdAt);
  const when = createdAt ? ` (ثبت‌شده در ${createdAt})` : "";
  return `درخواست استرداد ${formatToman(refund.amountToman)}${when} برای پرداخت با شناسه ${isolateLtr(refund.paymentId)} تأیید و اجرا شود؟ با تأیید، مبلغ از درگاه به پرداخت‌کننده برمی‌گردد، اشتراک کاربر لغو می‌شود و این اقدام برگشت‌ناپذیر است.`;
}

export function rejectConfirmDescription(
  pending: AdminRefundRejectPending,
): string {
  return `درخواست استرداد ${formatToman(pending.refund.amountToman)} برای پرداخت با شناسه ${isolateLtr(pending.refund.paymentId)} با دلیل «${pending.reason}» رد شود؟ این اقدام برگشت‌ناپذیر است و پس از آن این درخواست دیگر قابل تأیید نیست.`;
}
