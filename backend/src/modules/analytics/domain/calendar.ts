import { tehranDayKey } from '../../ai-tutor/domain/quota-day';

export { tehranDayKey };

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toFaDigits(value: number | string): string {
  return String(value).replace(
    /\d/g,
    (digit) => FA_DIGITS[Number(digit)] ?? digit,
  );
}

export function addDayKey(dayKey: string, delta: number): string {
  const date = new Date(`${dayKey}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function diffDayKeys(from: string, to: string): number {
  const start = Date.parse(`${from}T12:00:00.000Z`);
  const end = Date.parse(`${to}T12:00:00.000Z`);
  return Math.round((end - start) / 86_400_000);
}

/** 0 = Saturday (Iranian week start) … 6 = Friday. */
export function tehranWeekdayIndex(now: Date): number {
  const short = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tehran',
    weekday: 'short',
  }).format(now);
  const map: Record<string, number> = {
    Sat: 0,
    Sun: 1,
    Mon: 2,
    Tue: 3,
    Wed: 4,
    Thu: 5,
    Fri: 6,
  };
  return map[short] ?? 0;
}

export function startOfTehranWeek(now: Date): string {
  const today = tehranDayKey(now);
  return addDayKey(today, -tehranWeekdayIndex(now));
}

export type WeekWindow = {
  start: string;
  end: string;
  label: string;
};

export function lastNWeeks(now: Date, n: number): WeekWindow[] {
  const currentStart = startOfTehranWeek(now);
  const today = tehranDayKey(now);
  return Array.from({ length: n }, (_, index) => {
    const offset = n - 1 - index;
    const start = addDayKey(currentStart, -7 * offset);
    const end = offset === 0 ? today : addDayKey(start, 6);
    const label = offset === 0 ? 'این هفته' : `${toFaDigits(offset)} هفته پیش`;
    return { start, end, label };
  });
}

export function inDayRange(
  dayKey: string,
  start: string,
  end: string,
): boolean {
  return dayKey >= start && dayKey <= end;
}

export function streakDays(
  activeDays: Iterable<string>,
  today: string,
): number {
  const days = new Set(activeDays);
  const yesterday = addDayKey(today, -1);
  if (!days.has(today) && !days.has(yesterday)) return 0;

  let cursor = days.has(today) ? today : yesterday;
  let count = 0;
  while (days.has(cursor)) {
    count += 1;
    cursor = addDayKey(cursor, -1);
  }
  return count;
}

export function formatRelativeFa(at: Date, now: Date): string {
  const diffMs = now.getTime() - at.getTime();
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 1) return 'همین الان';
  if (hours < 24) return `${toFaDigits(hours)} ساعت پیش`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'دیروز';
  return `${toFaDigits(days)} روز پیش`;
}
