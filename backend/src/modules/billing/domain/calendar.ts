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

export function formatFaToman(amount: number): string {
  return `${new Intl.NumberFormat('fa-IR').format(amount)} تومان`;
}

export function formatFaDateTimeTehran(date: Date): string {
  return new Intl.DateTimeFormat('fa-IR', {
    timeZone: TEHRAN_TZ,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
