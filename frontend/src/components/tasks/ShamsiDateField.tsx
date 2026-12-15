"use client";

import { useMemo } from "react";
import {
  JALALI_MONTHS,
  clampJalaliDay,
  gregorianToJalali,
  jalaliMonthLength,
  jalaliToGregorian,
  tehranJalaliToday,
  toFaDigits,
  type JalaliDate,
} from "@/lib/calendar/jalali";

type ShamsiDateFieldProps = {
  label: string;
  value: string;
  onChange: (dayKey: string) => void;
  hint?: string;
};

export function ShamsiDateField({
  label,
  value,
  onChange,
  hint = "تقویم هجری شمسی",
}: ShamsiDateFieldProps) {
  const jalali = gregorianToJalali(value);
  const today = tehranJalaliToday();

  const years = useMemo(() => {
    const set = new Set([
      today.jy - 1,
      today.jy,
      today.jy + 1,
      today.jy + 2,
      jalali.jy,
    ]);
    return [...set].sort((a, b) => a - b);
  }, [jalali.jy, today.jy]);

  const dayCount = jalaliMonthLength(jalali.jy, jalali.jm);

  function patch(next: Partial<JalaliDate>) {
    const clamped = clampJalaliDay(
      next.jy ?? jalali.jy,
      next.jm ?? jalali.jm,
      next.jd ?? jalali.jd,
    );
    onChange(jalaliToGregorian(clamped.jy, clamped.jm, clamped.jd));
  }

  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold text-foreground">{label}</legend>
      <div className="grid grid-cols-3 gap-2">
        <label className="block">
          <span className="mb-1 block text-[11px] font-semibold text-muted-fg">روز</span>
          <select
            className="field-control"
            value={jalali.jd}
            onChange={(event) => patch({ jd: Number(event.target.value) })}
            required
            aria-label="روز شمسی"
          >
            {Array.from({ length: dayCount }, (_, index) => index + 1).map((day) => (
              <option key={day} value={day}>
                {toFaDigits(day)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-semibold text-muted-fg">ماه</span>
          <select
            className="field-control"
            value={jalali.jm}
            onChange={(event) => patch({ jm: Number(event.target.value) })}
            required
            aria-label="ماه شمسی"
          >
            {JALALI_MONTHS.map((name, index) => (
              <option key={name} value={index + 1}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-semibold text-muted-fg">سال</span>
          <select
            className="field-control"
            value={jalali.jy}
            onChange={(event) => patch({ jy: Number(event.target.value) })}
            required
            aria-label="سال شمسی"
          >
            {years.map((year) => (
              <option key={year} value={year}>
                {toFaDigits(year)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {hint ? <p className="mt-1.5 text-xs text-muted-fg">{hint}</p> : null}
    </fieldset>
  );
}
