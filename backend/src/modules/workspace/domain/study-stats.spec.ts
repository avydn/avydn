import {
  buildStudyStats,
  studyRangeBounds,
  type StudyRange,
} from './study-stats';
import type { StudySessionRecord } from './study-session';

function session(
  dayIso: string,
  durationMinutes: number,
  subject = 'math',
): StudySessionRecord {
  const startedAt = new Date(dayIso);
  return {
    id: `${dayIso}-${subject}`,
    studentId: '11111111-1111-1111-1111-111111111111',
    subject,
    topic: null,
    taskId: null,
    startedAt,
    endedAt: null,
    durationMinutes,
    focusScore: null,
    source: 'manual',
    note: null,
    createdAt: startedAt,
    updatedAt: startedAt,
  };
}

const TODAY = '2026-12-08';

describe('studyRangeBounds', () => {
  it('returns rolling week/month windows ending today', () => {
    expect(studyRangeBounds('week', TODAY)).toEqual({
      from: '2026-12-02',
      to: TODAY,
    });
    expect(studyRangeBounds('month', TODAY)).toEqual({
      from: '2026-11-09',
      to: TODAY,
    });
  });
});

describe('buildStudyStats', () => {
  function stats(
    range: StudyRange,
    sessions: StudySessionRecord[],
    target?: number | null,
  ) {
    const { from, to } = studyRangeBounds(range, TODAY);
    return buildStudyStats(sessions, {
      range,
      from,
      to,
      today: TODAY,
      weeklyTargetMinutes: target,
    });
  }

  it('returns an empty range with zero-filled days and weekdays', () => {
    const result = stats('week', []);
    expect(result.totalMinutes).toBe(0);
    expect(result.todayMinutes).toBe(0);
    expect(result.daily).toHaveLength(7);
    expect(result.daily.every((day) => day.minutes === 0)).toBe(true);
    expect(result.byWeekday).toHaveLength(7);
    expect(result.bySubject).toEqual([]);
    expect(result.streakDays).toBe(0);
    expect(result.targetMinutes).toBeNull();
  });

  it('groups by Tehran day, not UTC day', () => {
    // 20:00Z is 23:30 the same Tehran day; 21:00Z the previous day is 00:30
    // on the selected day. A 21:00Z session on the selected UTC day belongs
    // to the next Tehran day and must stay outside the week window.
    const result = stats('week', [
      session('2026-12-08T20:00:00.000Z', 10),
      session('2026-12-07T21:00:00.000Z', 20),
      session('2026-12-08T21:00:00.000Z', 30),
    ]);
    expect(result.daily.find((day) => day.date === '2026-12-08')?.minutes).toBe(
      30,
    );
    expect(
      result.daily.find((day) => day.date === '2026-12-09'),
    ).toBeUndefined();
    expect(result.todayMinutes).toBe(30);
    expect(result.totalMinutes).toBe(30);
  });

  it('counts the streak ending today or yesterday', () => {
    const sessions = [
      session('2026-12-08T08:00:00.000Z', 5),
      session('2026-12-07T08:00:00.000Z', 5),
      session('2026-12-06T08:00:00.000Z', 5),
      session('2026-12-04T08:00:00.000Z', 5),
    ];
    expect(stats('week', sessions).streakDays).toBe(3);

    const yesterdayOnly = [session('2026-12-07T08:00:00.000Z', 5)];
    expect(stats('week', yesterdayOnly).streakDays).toBe(1);
  });

  it('does not cap the streak at the selected range', () => {
    const sessions = Array.from({ length: 10 }, (_, index) =>
      session(
        new Date(
          Date.parse('2026-12-08T08:00:00.000Z') - index * 86_400_000,
        ).toISOString(),
        5,
      ),
    );
    const { from, to } = studyRangeBounds('week', TODAY);
    const result = buildStudyStats(sessions, {
      range: 'week',
      from,
      to,
      today: TODAY,
    });
    expect(result.streakDays).toBe(10);
  });

  it('computes subject shares with one decimal rounding', () => {
    const result = stats('week', [
      session('2026-12-08T08:00:00.000Z', 30, 'math'),
      session('2026-12-07T08:00:00.000Z', 10, 'physics'),
      session('2026-12-06T08:00:00.000Z', 10, 'physics'),
    ]);
    expect(result.bySubject).toEqual([
      { subject: 'math', minutes: 30, share: 60 },
      { subject: 'physics', minutes: 20, share: 40 },
    ]);
  });

  it('scales the weekly target to the range length', () => {
    expect(stats('week', [], 700).targetMinutes).toBe(700);
    expect(stats('month', [], 700).targetMinutes).toBe(3000);
  });
});
