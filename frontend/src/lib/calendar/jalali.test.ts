import { describe, expect, it } from "vitest";
import {
  formatJalaliDay,
  formatJalaliShortDay,
  gregorianToJalali,
  isJalaliLeapYear,
  jalaliMonthLength,
  jalaliToGregorian,
  jalaliWeekdayIndex,
  parseDayKey,
  tehranDayKey,
  toDayKey,
  toFaDigits,
} from "./jalali";

describe("jalali conversion anchors", () => {
  it("maps Nowruz 1403 to 2024-03-20 both ways", () => {
    expect(gregorianToJalali("2024-03-20")).toEqual({ jy: 1403, jm: 1, jd: 1 });
    expect(jalaliToGregorian(1403, 1, 1)).toBe("2024-03-20");
  });

  it("round-trips sample Gregorian dates", () => {
    for (const dayKey of ["2023-01-01", "2024-12-31", "2026-12-15", "2000-02-29"]) {
      const j = gregorianToJalali(dayKey);
      expect(jalaliToGregorian(j.jy, j.jm, j.jd)).toBe(dayKey);
    }
  });

  it("knows leap years and Esfand length", () => {
    expect(isJalaliLeapYear(1403)).toBe(true);
    expect(isJalaliLeapYear(1402)).toBe(false);
    expect(jalaliMonthLength(1403, 12)).toBe(30);
    expect(jalaliMonthLength(1402, 12)).toBe(29);
    expect(jalaliMonthLength(1403, 1)).toBe(31);
    expect(jalaliMonthLength(1403, 7)).toBe(30);
  });
});

describe("day keys and formatting", () => {
  it("pads day keys and parses them back", () => {
    expect(toDayKey(2026, 1, 5)).toBe("2026-01-05");
    expect(parseDayKey("2026-01-05")).toEqual({ gy: 2026, gm: 1, gd: 5 });
  });

  it("converts digits to Persian", () => {
    expect(toFaDigits("a12-1403")).toBe("a۱۲-۱۴۰۳");
    expect(toFaDigits(7)).toBe("۷");
    expect(toFaDigits(1.5)).toBe("۱.۵");
    expect(toFaDigits(-3)).toBe("-۳");
    expect(toFaDigits("\u0660\u0661\u0662")).toBe("۰۱۲");
    expect(toFaDigits("۰۱۲")).toBe("۰۱۲");
    expect(toFaDigits(toFaDigits("12.5"))).toBe("۱۲.۵");
  });

  it("uses the Tehran timezone for the day key", () => {
    // 2026-12-15T20:30Z is already 2026-12-16 00:00 in Asia/Tehran (+03:30).
    expect(tehranDayKey(new Date("2026-12-15T20:30:00.000Z"))).toBe("2026-12-16");
    expect(tehranDayKey(new Date("2026-12-15T10:00:00.000Z"))).toBe("2026-12-15");
  });

  it("formats weekday and short day in Persian", () => {
    // 2024-03-20 was a Wednesday -> Jalali weekday index 4 (Saturday = 0).
    expect(jalaliWeekdayIndex("2024-03-20")).toBe(4);
    expect(formatJalaliDay("2024-03-20")).toBe("چهارشنبه ۱ فروردین ۱۴۰۳");
    expect(formatJalaliShortDay("2024-03-20")).toBe("۱ فروردین");
  });
});
