import {
  addDayKey,
  eachDayKey,
  tehranDayKey,
  weekdayIndexUtcDate,
} from './dates';
import type { StudySessionRecord } from './study-session';

export const STUDY_RANGES = ['week', 'month'] as const;
export type StudyRange = (typeof STUDY_RANGES)[number];

export function isStudyRange(value: string): value is StudyRange {
  return (STUDY_RANGES as readonly string[]).includes(value);
}

export type StudyStats = {
  range: StudyRange;
  from: string;
  to: string;
  totalMinutes: number;
  todayMinutes: number;
  targetMinutes: number | null;
  streakDays: number;
  daily: { date: string; minutes: number }[];
  bySubject: { subject: string; minutes: number; share: number }[];
  byWeekday: { weekday: number; minutes: number }[];
};

export function studyRangeBounds(
  range: StudyRange,
  today: string,
): { from: string; to: string } {
  return range === 'week'
    ? { from: addDayKey(today, -6), to: today }
    : { from: addDayKey(today, -29), to: today };
}

/**
 * Pure aggregation over sessions. `sessions` may include a lookback beyond
 * [from, to] so the streak is not capped by the selected range window.
 */
export function buildStudyStats(
  sessions: StudySessionRecord[],
  options: {
    range: StudyRange;
    from: string;
    to: string;
    today?: string;
    weeklyTargetMinutes?: number | null;
  },
): StudyStats {
  const today = options.today ?? tehranDayKey();
  const { from, to, range } = options;
  const days = eachDayKey(from, to);

  const inRange = sessions.filter((session) => {
    const day = tehranDayKey(session.startedAt);
    return day >= from && day <= to;
  });

  const minutesByDay = new Map<string, number>();
  for (const session of sessions) {
    const day = tehranDayKey(session.startedAt);
    minutesByDay.set(
      day,
      (minutesByDay.get(day) ?? 0) + session.durationMinutes,
    );
  }

  const daily = days.map((date) => ({
    date,
    minutes: inRange
      .filter((session) => tehranDayKey(session.startedAt) === date)
      .reduce((sum, session) => sum + session.durationMinutes, 0),
  }));
  const totalMinutes = daily.reduce((sum, day) => sum + day.minutes, 0);

  const subjectTotals = new Map<string, number>();
  const weekdayTotals = Array.from({ length: 7 }, () => 0);
  for (const session of inRange) {
    subjectTotals.set(
      session.subject,
      (subjectTotals.get(session.subject) ?? 0) + session.durationMinutes,
    );
    weekdayTotals[weekdayIndexUtcDate(tehranDayKey(session.startedAt))] +=
      session.durationMinutes;
  }

  const bySubject = [...subjectTotals.entries()]
    .map(([subject, minutes]) => ({
      subject,
      minutes,
      share:
        totalMinutes === 0
          ? 0
          : Math.round((minutes / totalMinutes) * 1000) / 10,
    }))
    .sort(
      (a, b) => b.minutes - a.minutes || a.subject.localeCompare(b.subject),
    );

  const activeDays = new Set(
    sessions
      .filter((session) => tehranDayKey(session.startedAt) <= today)
      .map((session) => tehranDayKey(session.startedAt)),
  );
  let cursor = activeDays.has(today) ? today : addDayKey(today, -1);
  let streakDays = 0;
  while (activeDays.has(cursor)) {
    streakDays += 1;
    cursor = addDayKey(cursor, -1);
  }

  const weeklyTarget = options.weeklyTargetMinutes ?? null;

  return {
    range,
    from,
    to,
    totalMinutes,
    todayMinutes: minutesByDay.get(today) ?? 0,
    targetMinutes:
      weeklyTarget == null
        ? null
        : Math.round((weeklyTarget * days.length) / 7),
    streakDays,
    daily,
    bySubject,
    byWeekday: weekdayTotals.map((minutes, weekday) => ({ weekday, minutes })),
  };
}
