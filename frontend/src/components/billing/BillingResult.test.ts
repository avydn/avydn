import { describe, expect, it } from "vitest";
import { resolveOutcome } from "./BillingResult";

describe("resolveOutcome", () => {
  it("maps every concrete outcome the backend can send", () => {
    const concrete = [
      "paid",
      "already_processed",
      "cancelled",
      "gateway_failed",
      "missing_authority",
      "not_found",
    ] as const;
    for (const outcome of concrete) {
      expect(resolveOutcome(outcome, null, null)).toBe(outcome);
    }
  });

  it("returns unknown when the URL carries no result parameter", () => {
    expect(resolveOutcome(null, null, null)).toBe("unknown");
  });

  it("returns unknown for an unrecognized outcome", () => {
    expect(resolveOutcome("bogus", null, null)).toBe("unknown");
    expect(resolveOutcome("", null, null)).toBe("unknown");
  });

  it("keeps the paid status hint", () => {
    expect(resolveOutcome(null, "paid", null)).toBe("paid");
    expect(resolveOutcome("bogus", "paid", null)).toBe("paid");
  });

  it("maps real failure codes to their concrete outcomes", () => {
    expect(resolveOutcome(null, "failed", "PAYMENT_FAILED")).toBe("gateway_failed");
    expect(resolveOutcome(null, null, "NOT_FOUND")).toBe("not_found");
    expect(resolveOutcome(null, null, "VALIDATION")).toBe("missing_authority");
  });

  it("does not treat a bare failed status as a gateway rejection", () => {
    expect(resolveOutcome(null, "failed", null)).toBe("unknown");
  });

  it("prefers an explicit concrete outcome over hints", () => {
    expect(resolveOutcome("cancelled", "paid", "PAYMENT_FAILED")).toBe("cancelled");
  });

  it("only reports gateway_failed with explicit evidence", () => {
    const cases: Array<[string | null, string | null, string | null]> = [
      [null, null, null],
      ["bogus", null, null],
      [null, "failed", null],
      [null, null, "SOMETHING_ELSE"],
    ];
    for (const [outcome, status, code] of cases) {
      expect(resolveOutcome(outcome, status, code)).not.toBe("gateway_failed");
    }
  });
});
