const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function addCalendarDays(from: Date, days: number): Date {
  return new Date(from.getTime() + days * MS_PER_DAY);
}

/** New endsAt = periodDays after max(now, currentEndsAt). */
export function extendSubscriptionEnd(
  now: Date,
  currentEndsAt: Date | null,
  periodDays: number,
): Date {
  const base =
    currentEndsAt && currentEndsAt.getTime() > now.getTime()
      ? currentEndsAt
      : now;
  return addCalendarDays(base, periodDays);
}

export function isSubscriptionLive(
  status: string,
  endsAt: Date,
  now: Date,
): boolean {
  return status === 'active' && endsAt.getTime() > now.getTime();
}
