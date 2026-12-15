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

/** UTC midnight corresponding to the Tehran calendar date (for DATE columns). */
export function tehranDayDate(now = new Date()): Date {
  return new Date(`${tehranDayKey(now)}T00:00:00.000Z`);
}

export function dateToDayKey(day: Date): string {
  return day.toISOString().slice(0, 10);
}
