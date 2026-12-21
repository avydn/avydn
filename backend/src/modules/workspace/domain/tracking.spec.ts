import { addDayKey, tehranDayKey, tehranDayStart } from './dates';
import { buildTaskSummary } from './tracking';
import { makeTaskRecord } from '../testing/in-memory-task.repository';

describe('task tracking', () => {
  it('counts completions across the current week, not only today', () => {
    // Wednesday 13:30 in Tehran.
    const now = new Date('2026-08-19T10:00:00.000Z');
    const today = tehranDayKey(now);

    const summary = buildTaskSummary(
      [
        makeTaskRecord({
          status: 'done',
          completedAt: tehranDayStart(today),
        }),
        makeTaskRecord({
          status: 'done',
          completedAt: tehranDayStart(addDayKey(today, -1)),
        }),
        makeTaskRecord({
          status: 'done',
          completedAt: tehranDayStart(addDayKey(today, -8)),
        }),
        makeTaskRecord({ status: 'done', completedAt: null }),
      ],
      now,
    );

    expect(summary.completedThisWeek).toBe(2);
    // Done tasks never feed the forward-looking due counter.
    expect(summary.dueThisWeek).toBe(0);
  });

  it('keeps dueThisWeek on the forward window from today', () => {
    const now = new Date('2026-08-19T10:00:00.000Z');
    const today = tehranDayKey(now);

    const summary = buildTaskSummary(
      [
        makeTaskRecord({ dueDate: new Date(`${today}T00:00:00.000Z`) }),
        makeTaskRecord({
          dueDate: new Date(`${addDayKey(today, 6)}T00:00:00.000Z`),
        }),
        makeTaskRecord({
          dueDate: new Date(`${addDayKey(today, 7)}T00:00:00.000Z`),
        }),
        makeTaskRecord({
          dueDate: new Date(`${addDayKey(today, -1)}T00:00:00.000Z`),
        }),
      ],
      now,
    );

    expect(summary.dueThisWeek).toBe(2);
  });

  it('counts a 00:00 Tehran completion on its Tehran day', () => {
    // Saturday 10:00 in Tehran: the first day of the Iranian week.
    const now = new Date('2026-08-15T06:30:00.000Z');
    const today = tehranDayKey(now);
    const weekStartMidnight = tehranDayStart(today);
    // 23:59 Tehran the day before: same UTC day as the midnight above, but
    // belongs to the previous Tehran day (and the previous week).
    const previousDayLastMinute = new Date(
      weekStartMidnight.getTime() - 60_000,
    );

    expect(tehranDayKey(previousDayLastMinute)).toBe(addDayKey(today, -1));

    const summary = buildTaskSummary(
      [
        makeTaskRecord({
          status: 'done',
          completedAt: weekStartMidnight,
        }),
        makeTaskRecord({
          status: 'done',
          completedAt: previousDayLastMinute,
        }),
      ],
      now,
    );

    expect(summary.completedThisWeek).toBe(1);
  });
});
