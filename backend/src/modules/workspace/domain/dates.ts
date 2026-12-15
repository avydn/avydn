const TEHRAN_TZ = 'Asia/Tehran';

/** Calendar day in Asia/Tehran as YYYY-MM-DD. */
export function tehranDayKey(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TEHRAN_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function dateToDayKey(day: Date): string {
  return day.toISOString().slice(0, 10);
}

export function dayKeyToDate(dayKey: string): Date {
  return new Date(`${dayKey}T00:00:00.000Z`);
}

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDayKey(value: string): boolean {
  if (!DAY_KEY_RE.test(value)) return false;
  const date = dayKeyToDate(value);
  return !Number.isNaN(date.getTime()) && dateToDayKey(date) === value;
}

export function addDayKey(dayKey: string, delta: number): string {
  const date = dayKeyToDate(dayKey);
  date.setUTCDate(date.getUTCDate() + delta);
  return dateToDayKey(date);
}

export function startOfGregorianMonth(dayKey: string): string {
  return `${dayKey.slice(0, 7)}-01`;
}

export function endOfGregorianMonth(dayKey: string): string {
  const nextMonth = dayKeyToDate(`${dayKey.slice(0, 7)}-01`);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  nextMonth.setUTCDate(0);
  return dateToDayKey(nextMonth);
}

export function eachDayKey(from: string, to: string): string[] {
  const days: string[] = [];
  let cursor = from;
  while (cursor <= to) {
    days.push(cursor);
    cursor = addDayKey(cursor, 1);
  }
  return days;
}

/** 0 = Saturday … 6 = Friday (Iranian week). */
export function weekdayIndexUtcDate(dayKey: string): number {
  const utcDay = dayKeyToDate(dayKey).getUTCDay();
  return (utcDay + 1) % 7;
}

export function isIranianWeekend(dayKey: string): boolean {
  return weekdayIndexUtcDate(dayKey) === 6;
}

/** Tehran has had a fixed +03:30 offset (no DST) since 2022. */
export function tehranDayStart(dayKey: string): Date {
  return new Date(`${dayKey}T00:00:00+03:30`);
}
