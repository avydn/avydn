import { describe, expect, it } from "vitest";
import { REFUND_STATUS_LABELS, type RefundRequestStatus } from "./types";

describe("REFUND_STATUS_LABELS", () => {
  it("labels every refund status in Persian", () => {
    const statuses: RefundRequestStatus[] = [
      "pending_review",
      "approved",
      "rejected",
      "processing",
      "refunded",
      "failed",
    ];
    for (const status of statuses) {
      expect(REFUND_STATUS_LABELS[status]).toBeTruthy();
      expect(REFUND_STATUS_LABELS[status]).not.toBe(status);
    }
    expect(Object.keys(REFUND_STATUS_LABELS)).toHaveLength(statuses.length);
  });
});
