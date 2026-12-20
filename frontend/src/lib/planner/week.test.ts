import { describe, expect, it } from "vitest";
import {
  currentWeekStart,
  saturdayOfWeek,
  weekDays,
  weekdayLabel,
} from "./week";

const SATURDAY = "2026-12-12";
const SUNDAY = "2026-12-13";
const FRIDAY = "2026-12-18";
const WEEK = [
  "2026-12-12",
  "2026-12-13",
  "2026-12-14",
  "2026-12-15",
  "2026-12-16",
  "2026-12-17",
  "2026-12-18",
];

describe("saturdayOfWeek", () => {
  it("keeps a Saturday unchanged", () => {
    expect(saturdayOfWeek(SATURDAY)).toBe(SATURDAY);
  });

  it("walks Sunday back one day", () => {
    expect(saturdayOfWeek(SUNDAY)).toBe(SATURDAY);
  });

  it("walks Friday back six days", () => {
    expect(saturdayOfWeek(FRIDAY)).toBe(SATURDAY);
  });

  it("crosses a Jalali month boundary", () => {
    // 2024-03-20 is 1403-01-01, a Wednesday.
    expect(saturdayOfWeek("2024-03-20")).toBe("2024-03-16");
  });
});

describe("weekDays", () => {
  it("always returns Saturday..Friday, whatever weekday the input is", () => {
    expect(weekDays(SATURDAY)).toEqual(WEEK);
    expect(weekDays(SUNDAY)).toEqual(WEEK);
    expect(weekDays(FRIDAY)).toEqual(WEEK);
  });
});

describe("weekdayLabel", () => {
  it("labels Friday as Friday even when weekStart is Friday", () => {
    expect(weekdayLabel(FRIDAY, FRIDAY)).toBe("جمعه");
  });

  it("derives each label from the calendar, not the array position", () => {
    expect(weekdayLabel(SATURDAY, FRIDAY)).toBe("شنبه");
    expect(weekdayLabel(SUNDAY, FRIDAY)).toBe("یکشنبه");
    expect(weekdayLabel(FRIDAY, SATURDAY)).toBe("جمعه");
  });

  it("falls back to the day key outside the week", () => {
    expect(weekdayLabel("2026-12-19", SATURDAY)).toBe("2026-12-19");
  });
});

describe("currentWeekStart", () => {
  it("uses the Tehran date across the midnight edge, not the UTC date", () => {
    // 2026-12-18T21:00Z is Saturday 2026-12-19 00:30 in Tehran.
    expect(currentWeekStart(new Date("2026-12-18T21:00:00.000Z"))).toBe(
      "2026-12-19",
    );
    // One minute earlier it is still Friday 23:59 in Tehran.
    expect(currentWeekStart(new Date("2026-12-18T20:29:00.000Z"))).toBe(
      SATURDAY,
    );
  });
});
