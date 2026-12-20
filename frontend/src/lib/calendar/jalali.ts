/** Jalali (Shamsi) calendar helpers. Storage stays Gregorian YYYY-MM-DD. */

export type JalaliDate = {
  jy: number;
  jm: number;
  jd: number;
};

export const JALALI_MONTHS = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
] as const;

export const JALALI_WEEKDAYS = [
  "شنبه",
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه",
] as const;

const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"] as const;

/**
 * Converts ASCII and Arabic-Indic digits to Persian digits.
 * Persian input passes through unchanged (idempotent). Separators such as the
 * decimal point are intentionally left as-is, because a dot can also be
 * sentence punctuation.
 */
export function toFaDigits(value: number | string): string {
  return String(value)
    .replace(/\d/g, (digit) => FA_DIGITS[Number(digit)] ?? digit)
    .replace(
      /[\u0660-\u0669]/g,
      (digit) => FA_DIGITS[digit.charCodeAt(0) - 0x0660] ?? digit,
    );
}

export function tehranDayKey(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function parseDayKey(dayKey: string): { gy: number; gm: number; gd: number } {
  const [gy, gm, gd] = dayKey.split("-").map(Number);
  return { gy, gm, gd };
}

export function toDayKey(gy: number, gm: number, gd: number): string {
  return `${String(gy).padStart(4, "0")}-${String(gm).padStart(2, "0")}-${String(gd).padStart(2, "0")}`;
}

function div(a: number, b: number): number {
  return Math.trunc(a / b);
}

/** Gregorian YYYY-MM-DD → Jalali. */
export function gregorianToJalali(dayKey: string): JalaliDate {
  const { gy, gm, gd } = parseDayKey(dayKey);
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    div(gy2 + 3, 4) -
    div(gy2 + 99, 100) +
    div(gy2 + 399, 400) +
    gd +
    g_d_m[gm - 1];
  let jy = -1595 + 33 * div(days, 12053);
  days %= 12053;
  jy += 4 * div(days, 1461);
  days %= 1461;
  if (days > 365) {
    jy += div(days - 1, 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + div(days, 31) : 7 + div(days - 186, 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return { jy, jm, jd };
}

/** Jalali → Gregorian YYYY-MM-DD. */
export function jalaliToGregorian(jy: number, jm: number, jd: number): string {
  jy += 1595;
  let days =
    -355668 +
    365 * jy +
    div(jy, 33) * 8 +
    div((jy % 33) + 3, 4) +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * div(days, 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * div(--days, 36524);
    days %= 36524;
    if (days >= 365) days += 1;
  }
  gy += 4 * div(days, 1461);
  days %= 1461;
  if (days > 365) {
    gy += div(days - 1, 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const sal_a = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  for (gm = 1; gm < 13 && gd > sal_a[gm]; gm += 1) {
    gd -= sal_a[gm];
  }
  return toDayKey(gy, gm, gd);
}

export function isJalaliLeapYear(jy: number): boolean {
  const last = gregorianToJalali(jalaliToGregorian(jy, 12, 30));
  return last.jy === jy && last.jm === 12 && last.jd === 30;
}

export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function jalaliMonthRange(jy: number, jm: number): { from: string; to: string } {
  return {
    from: jalaliToGregorian(jy, jm, 1),
    to: jalaliToGregorian(jy, jm, jalaliMonthLength(jy, jm)),
  };
}

export function addJalaliMonth(jy: number, jm: number, delta: number): JalaliDate {
  const total = jy * 12 + (jm - 1) + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = ((total % 12) + 12) % 12;
  return { jy: nextYear, jm: nextMonth + 1, jd: 1 };
}

export function clampJalaliDay(jy: number, jm: number, jd: number): JalaliDate {
  const max = jalaliMonthLength(jy, jm);
  return { jy, jm, jd: Math.min(Math.max(jd, 1), max) };
}

/** 0 = Saturday … 6 = Friday. */
export function jalaliWeekdayIndex(dayKey: string): number {
  const utcDay = new Date(`${dayKey}T00:00:00.000Z`).getUTCDay();
  return (utcDay + 1) % 7;
}

export function formatJalaliDay(dayKey: string): string {
  const { jy, jm, jd } = gregorianToJalali(dayKey);
  const weekday = JALALI_WEEKDAYS[jalaliWeekdayIndex(dayKey)];
  return `${weekday} ${toFaDigits(jd)} ${JALALI_MONTHS[jm - 1]} ${toFaDigits(jy)}`;
}

export function formatJalaliShortDay(dayKey: string): string {
  const { jm, jd } = gregorianToJalali(dayKey);
  return `${toFaDigits(jd)} ${JALALI_MONTHS[jm - 1]}`;
}

export function formatJalaliMonthYear(jy: number, jm: number): string {
  return `${JALALI_MONTHS[jm - 1]} ${toFaDigits(jy)}`;
}

/**
 * Formats an ISO day key (YYYY-MM-DD) or timestamp as a Jalali day with
 * Persian digits, e.g. «۲۹ آذر ۱۴۰۵». Timestamps are resolved to their Tehran
 * calendar day; the stored value itself stays Gregorian.
 */
export function formatFaDate(iso: string): string {
  const dayKey = iso.length > 10 ? tehranDayKey(new Date(iso)) : iso.slice(0, 10);
  const { jy, jm, jd } = gregorianToJalali(dayKey);
  return `${toFaDigits(jd)} ${JALALI_MONTHS[jm - 1]} ${toFaDigits(jy)}`;
}

/** Formats a Gregorian month key (YYYY-MM) as a Jalali month, e.g. «آذر ۱۴۰۵». */
export function formatFaMonth(isoMonth: string): string {
  const { jy, jm } = gregorianToJalali(`${isoMonth.slice(0, 7)}-01`);
  return formatJalaliMonthYear(jy, jm);
}

export function jalaliDayNumber(dayKey: string): string {
  return toFaDigits(gregorianToJalali(dayKey).jd);
}

export function tehranJalaliToday(now = new Date()): JalaliDate {
  return gregorianToJalali(tehranDayKey(now));
}
