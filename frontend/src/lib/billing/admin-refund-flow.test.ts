import { describe, expect, it } from "vitest";
import {
  approveConfirmDescription,
  approvePending,
  REJECT_REASON_REQUIRED,
  refundCommand,
  rejectConfirmDescription,
  rejectPending,
} from "./admin-refund-flow";
import { formatToman, type RefundRequest } from "./types";

const refund: RefundRequest = {
  id: "refund-1",
  paymentId: "payment-1",
  subscriptionId: "sub-1",
  amountToman: 1_290_000,
  reason: null,
  status: "pending_review",
  reviewReason: null,
  reviewedAt: null,
  gatewayRefundRef: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

describe("admin refund confirmation flow", () => {
  it("has no server command while no dialog is confirmed", () => {
    // Initial state and cancel both leave `pending` empty.
    expect(refundCommand(null)).toBeNull();
  });

  it("maps the approve confirmation to the approve command", () => {
    const pending = approvePending(refund);
    expect(pending.action).toBe("approve");
    expect(refundCommand(pending)).toEqual({
      type: "approve",
      refundId: refund.id,
    });
  });

  it("does not open the reject dialog without a reason", () => {
    for (const reason of [undefined, "", "   "]) {
      const result = rejectPending(refund, reason);
      expect(result).toEqual({ error: REJECT_REASON_REQUIRED });
      expect("pending" in result).toBe(false);
    }
  });

  it("opens the reject dialog with the trimmed reason", () => {
    const result = rejectPending(refund, "  مبلغ اشتباه  ");
    expect(result).toEqual({
      pending: { action: "reject", refund, reason: "مبلغ اشتباه" },
    });
    if ("pending" in result) {
      expect(refundCommand(result.pending)).toEqual({
        type: "reject",
        refundId: refund.id,
        reason: "مبلغ اشتباه",
      });
    }
  });

  it("names the amount and irreversibility in the approve description", () => {
    const pending = approvePending(refund);
    const description = approveConfirmDescription(pending.refund);
    expect(description).toContain(formatToman(refund.amountToman));
    expect(description).toContain("برگشت‌ناپذیر");
  });

  it("repeats the amount and reason in the reject description", () => {
    const result = rejectPending(refund, "دلیل بررسی");
    expect("pending" in result).toBe(true);
    if (!("pending" in result)) return;
    const description = rejectConfirmDescription(result.pending);
    expect(description).toContain(formatToman(refund.amountToman));
    expect(description).toContain("دلیل بررسی");
    expect(description).toContain("برگشت‌ناپذیر");
  });
});
