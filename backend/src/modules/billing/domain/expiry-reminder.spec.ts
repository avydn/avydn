import { addCalendarDays } from './subscription-period';
import {
  alreadySentExpiryReminder,
  EXPIRY_REMINDER_DAYS,
  isWithinExpiryReminderWindow,
} from './expiry-reminder';

describe('expiry reminder window', () => {
  const endsAt = new Date('2026-09-01T09:00:00.000Z');

  it('opens a few days before endsAt and closes at expiry', () => {
    expect(
      isWithinExpiryReminderWindow(
        addCalendarDays(endsAt, -(EXPIRY_REMINDER_DAYS + 1)),
        endsAt,
      ),
    ).toBe(false);
    expect(
      isWithinExpiryReminderWindow(
        addCalendarDays(endsAt, -EXPIRY_REMINDER_DAYS),
        endsAt,
      ),
    ).toBe(true);
    expect(
      isWithinExpiryReminderWindow(addCalendarDays(endsAt, -1), endsAt),
    ).toBe(true);
    expect(isWithinExpiryReminderWindow(endsAt, endsAt)).toBe(false);
    expect(
      isWithinExpiryReminderWindow(addCalendarDays(endsAt, 1), endsAt),
    ).toBe(false);
  });

  it('does not resend for the same endsAt', () => {
    expect(alreadySentExpiryReminder(null, endsAt)).toBe(false);
    expect(alreadySentExpiryReminder(endsAt, endsAt)).toBe(true);
    expect(alreadySentExpiryReminder(addCalendarDays(endsAt, -1), endsAt)).toBe(
      false,
    );
  });
});
