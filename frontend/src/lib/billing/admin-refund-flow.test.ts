import { describe, expect, it, vi } from "vitest";
import {
  approveConfirmDescription,
  approvePending,
  executeRefundCommand,
  isolateLtr,
  REFUND_APPROVED_NOTICE,
  REFUND_REJECTED_NOTICE,
  REJECT_REASON_REQUIRED,
  refundCommand,
  rejectConfirmDescription,
  rejectPending,
  settleRefundCommand,
  type AdminRefundCommand,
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
    expect(description).toContain(isolateLtr(refund.paymentId));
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
    expect(description).toContain(isolateLtr(refund.paymentId));
    expect(description).toContain("دلیل بررسی");
    expect(description).toContain("برگشت‌ناپذیر");
  });

  it("isolates the payment id so RTL copy keeps its order", () => {
    expect(isolateLtr("payment-1")).toBe("\u2066payment-1\u2069");

    const approve = approveConfirmDescription(refund);
    expect(approve).toContain("\u2066payment-1\u2069");

    const result = rejectPending(refund, "دلیل بررسی");
    if (!("pending" in result)) throw new Error("expected a pending reject");
    expect(rejectConfirmDescription(result.pending)).toContain(
      "\u2066payment-1\u2069",
    );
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

describe("settleRefundCommand (#184)", () => {
  function harness(
    initial: { error?: string | null; notice?: string | null } = {},
  ) {
    const state: { error: string | null; notice: string | null } = {
      error: initial.error ?? null,
      notice: initial.notice ?? null,
    };
    const approve = vi.fn(async () => ({}));
    const reject = vi.fn(async () => ({}));
    // Mirrors AdminRefundsWorkspace.reload: a successful load clears the error.
    const reload = vi.fn(async () => {
      state.error = null;
    });
    const deps = {
      approve,
      reject,
      reload,
      setError: (message: string | null) => {
        state.error = message;
      },
      setNotice: (message: string | null) => {
        state.notice = message;
      },
      failureMessage: (_error: unknown, type: AdminRefundCommand["type"]) =>
        type === "approve" ? "approve failed" : "reject failed",
    };
    return { approve, reject, reload, deps, state };
  }

  it("does nothing without a confirmed command", async () => {
    const h = harness();

    expect(await settleRefundCommand(null, h.deps)).toBeNull();
    expect(h.approve).not.toHaveBeenCalled();
    expect(h.reject).not.toHaveBeenCalled();
    expect(h.reload).not.toHaveBeenCalled();
    expect(h.state).toEqual({ error: null, notice: null });
  });

  it("keeps the failure message visible after the reload clears the page error", async () => {
    const h = harness();
    h.approve.mockRejectedValueOnce(new Error("network"));

    expect(
      await settleRefundCommand(refundCommand(approvePending(refund)), h.deps),
    ).toBe(false);

    expect(h.approve).toHaveBeenCalledTimes(1);
    expect(h.reload).toHaveBeenCalledTimes(1);
    expect(h.state).toEqual({ error: "approve failed", notice: null });
  });

  it("reports a reject failure with the reject message", async () => {
    const h = harness();
    h.reject.mockRejectedValueOnce(new Error("network"));
    const pending = rejectPending(refund, "مبلغ اشتباه");
    if (!("pending" in pending)) throw new Error("expected a pending reject");

    expect(await settleRefundCommand(refundCommand(pending.pending), h.deps)).toBe(
      false,
    );

    expect(h.reject).toHaveBeenCalledWith(refund.id, "مبلغ اشتباه");
    expect(h.reload).toHaveBeenCalledTimes(1);
    expect(h.state).toEqual({ error: "reject failed", notice: null });
  });

  it("shows the success notice and clears a previous error after the action", async () => {
    const h = harness({ error: "old error" });

    expect(
      await settleRefundCommand(refundCommand(approvePending(refund)), h.deps),
    ).toBe(true);

    expect(h.approve).toHaveBeenCalledTimes(1);
    expect(h.reload).toHaveBeenCalledTimes(1);
    expect(h.state).toEqual({ error: null, notice: REFUND_APPROVED_NOTICE });
  });

  it("uses the reject notice for a confirmed reject", async () => {
    const h = harness();
    const pending = rejectPending(refund, "دلیل بررسی");
    if (!("pending" in pending)) throw new Error("expected a pending reject");

    expect(await settleRefundCommand(refundCommand(pending.pending), h.deps)).toBe(
      true,
    );

    expect(h.state).toEqual({ error: null, notice: REFUND_REJECTED_NOTICE });
  });
});
