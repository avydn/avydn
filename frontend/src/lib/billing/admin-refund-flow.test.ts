import { describe, expect, it, vi } from "vitest";
import {
  approveConfirmDescription,
  approvePending,
  executeRefundCommand,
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

  it("names the amount, payment id and subscription cancellation in the approve description", () => {
    const pending = approvePending(refund);
    const description = approveConfirmDescription(pending.refund);
    expect(description).toContain(formatToman(refund.amountToman));
    expect(description).toContain(refund.paymentId);
    expect(description).toContain("اشتراک");
    expect(description).toContain("لغو");
    expect(description).toContain("برگشت‌ناپذیر");
  });

  it("repeats the amount, payment id and reason in the reject description", () => {
    const result = rejectPending(refund, "دلیل بررسی");
    expect("pending" in result).toBe(true);
    if (!("pending" in result)) return;
    const description = rejectConfirmDescription(result.pending);
    expect(description).toContain(formatToman(refund.amountToman));
    expect(description).toContain(refund.paymentId);
    expect(description).toContain("دلیل بررسی");
    expect(description).toContain("برگشت‌ناپذیر");
  });
});

describe("executeRefundCommand (#184)", () => {
  function fakeApi() {
    return {
      approve: vi.fn(async () => ({})),
      reject: vi.fn(async () => ({})),
    };
  }

  it("never calls the API without a confirmed command", async () => {
    const api = fakeApi();
    expect(await executeRefundCommand(null, api)).toBeNull();
    expect(api.approve).not.toHaveBeenCalled();
    expect(api.reject).not.toHaveBeenCalled();
  });

  it("runs an approved refund exactly once", async () => {
    const api = fakeApi();
    const command = refundCommand(approvePending(refund));
    expect(await executeRefundCommand(command, api)).toBe("approve");
    expect(api.approve).toHaveBeenCalledTimes(1);
    expect(api.approve).toHaveBeenCalledWith(refund.id);
    expect(api.reject).not.toHaveBeenCalled();
  });

  it("runs a rejected refund exactly once with its reason", async () => {
    const api = fakeApi();
    const result = rejectPending(refund, "مبلغ اشتباه");
    if (!("pending" in result)) throw new Error("expected a pending reject");
    expect(await executeRefundCommand(refundCommand(result.pending), api)).toBe(
      "reject",
    );
    expect(api.reject).toHaveBeenCalledTimes(1);
    expect(api.reject).toHaveBeenCalledWith(refund.id, "مبلغ اشتباه");
    expect(api.approve).not.toHaveBeenCalled();
  });

  it("propagates a failure without retrying the request", async () => {
    const api = fakeApi();
    api.approve.mockRejectedValueOnce(new Error("network"));
    const command = refundCommand(approvePending(refund));
    await expect(executeRefundCommand(command, api)).rejects.toThrow("network");
    expect(api.approve).toHaveBeenCalledTimes(1);
  });
});
