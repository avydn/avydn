import { addCalendarDays } from './subscription-period';

/** Days before endsAt when the expiry reminder may be sent. */
export const EXPIRY_REMINDER_DAYS = 3;

export function isWithinExpiryReminderWindow(now: Date, endsAt: Date): boolean {
  if (endsAt.getTime() <= now.getTime()) {
    return false;
  }
  const windowStart = addCalendarDays(endsAt, -EXPIRY_REMINDER_DAYS);
  return now.getTime() >= windowStart.getTime();
}

export function alreadySentExpiryReminder(
  reminderSentForEndsAt: Date | null | undefined,
  endsAt: Date,
): boolean {
  if (!reminderSentForEndsAt) {
    return false;
  }
  return reminderSentForEndsAt.getTime() >= endsAt.getTime();
}

export function isExpiringSoon(
  status: string,
  endsAt: Date | null | undefined,
  now: Date,
): boolean {
  return (
    status === 'active' &&
    endsAt != null &&
    isWithinExpiryReminderWindow(now, endsAt)
  );
}
