/** Week helpers for the planner. The Iranian week starts on Saturday. */

import {
  JALALI_WEEKDAYS,
  gregorianToJalali,
  jalaliMonthLength,
  jalaliToGregorian,
  jalaliWeekdayIndex,
  tehranDayKey,
} from "@/lib/calendar/jalali";

export const WEEKDAY_LABELS: readonly string[] = JALALI_WEEKDAYS;

/** Adds days to a day key through the Jalali calendar (never raw Date math). */
function addDays(dayKey: string, delta: number): string {
  const { jy, jm, jd } = gregorianToJalali(dayKey);
  let year = jy;
  let month = jm;
  let day = jd + delta;
  while (day < 1) {
    month -= 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
    day += jalaliMonthLength(year, month);
  }
  while (day > jalaliMonthLength(year, month)) {
    day -= jalaliMonthLength(year, month);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return jalaliToGregorian(year, month, day);
}

/** The Saturday that starts the week containing `dayKey`. */
export function saturdayOfWeek(dayKey: string): string {
  return addDays(dayKey, -jalaliWeekdayIndex(dayKey));
}

/** The seven day keys of the week containing `weekStart`, Saturday first. */
export function weekDays(weekStart: string): string[] {
  const start = saturdayOfWeek(weekStart);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

/** Persian weekday label of `dayKey`, derived from the calendar, not the array index. */
export function weekdayLabel(dayKey: string, weekStart: string): string {
  if (!weekDays(weekStart).includes(dayKey)) return dayKey;
  return WEEKDAY_LABELS[jalaliWeekdayIndex(dayKey)] ?? dayKey;
}

/** Saturday of the current Tehran week (UTC between midnight and 03:30 differs). */
export function currentWeekStart(now = new Date()): string {
  return saturdayOfWeek(tehranDayKey(now));
}
