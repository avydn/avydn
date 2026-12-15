import { describe, expect, it } from "vitest";
import { isoToTehranParts, tehranDateTimeToIso } from "./time";

describe("Tehran time conversion", () => {
  it("converts a Tehran wall-clock time to ISO UTC (+03:30)", () => {
    expect(tehranDateTimeToIso("2026-12-15", "10:30")).toBe(
      "2026-12-15T07:00:00.000Z",
    );
  });

  it("splits an ISO instant into Tehran parts", () => {
    expect(isoToTehranParts("2026-12-15T07:00:00.000Z")).toEqual({
      dayKey: "2026-12-15",
      time: "10:30",
    });
    // 21:00Z is already the next Tehran day (00:30).
    expect(isoToTehranParts("2026-12-15T21:00:00.000Z")).toEqual({
      dayKey: "2026-12-16",
      time: "00:30",
    });
  });

  it("round-trips Tehran wall-clock times", () => {
    const iso = tehranDateTimeToIso("2026-03-01", "08:15");
    expect(isoToTehranParts(iso)).toEqual({ dayKey: "2026-03-01", time: "08:15" });
  });
});
