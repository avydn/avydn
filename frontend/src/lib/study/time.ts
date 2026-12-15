/** Iran has a fixed +03:30 offset, so ISO conversion needs no DST library. */
export function tehranDateTimeToIso(dayKey: string, time: string): string {
  return new Date(`${dayKey}T${time}:00+03:30`).toISOString();
}

export function isoToTehranParts(iso: string): { dayKey: string; time: string } {
  const date = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const find = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "00";
  return {
    dayKey: `${find("year")}-${find("month")}-${find("day")}`,
    time: `${find("hour")}:${find("minute")}`,
  };
}

export function currentTehranTime(): string {
  return isoToTehranParts(new Date().toISOString()).time;
}

export function tehranTodayKey(): string {
  return isoToTehranParts(new Date().toISOString()).dayKey;
}
