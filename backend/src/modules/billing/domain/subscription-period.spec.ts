import {
  addCalendarDays,
  extendSubscriptionEnd,
  isSubscriptionLive,
} from './subscription-period';

describe('subscription period', () => {
  const now = new Date('2026-08-17T09:00:00.000Z');

  it('extends from now when there is no live end date', () => {
    expect(extendSubscriptionEnd(now, null, 30)).toEqual(
      addCalendarDays(now, 30),
    );
    expect(
      extendSubscriptionEnd(now, new Date('2026-08-01T00:00:00.000Z'), 30),
    ).toEqual(addCalendarDays(now, 30));
  });

  it('extends from the current end when it is still in the future', () => {
    const endsAt = new Date('2026-09-01T00:00:00.000Z');
    expect(extendSubscriptionEnd(now, endsAt, 30)).toEqual(
      addCalendarDays(endsAt, 30),
    );
  });

  it('treats active rows past endsAt as not live', () => {
    expect(
      isSubscriptionLive('active', new Date('2026-08-16T00:00:00.000Z'), now),
    ).toBe(false);
    expect(
      isSubscriptionLive('active', new Date('2026-09-01T00:00:00.000Z'), now),
    ).toBe(true);
  });
});
