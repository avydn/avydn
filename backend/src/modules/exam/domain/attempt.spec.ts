import {
  assertAnswerCount,
  assertAttemptInProgress,
  assertNoActiveAttempt,
  assertValidTransition,
  attemptDeadline,
  attemptDurationSeconds,
  canTransitionAttempt,
  isAttemptExpired,
  type ExamAttemptRecord,
} from './attempt';

const attempt = (
  overrides: Partial<ExamAttemptRecord> = {},
): ExamAttemptRecord => ({
  id: 'attempt-1',
  examId: 'exam-1',
  studentId: 'student-1',
  status: 'in_progress',
  startedAt: new Date('2026-12-09T10:00:00.000Z'),
  submittedAt: null,
  gradedAt: null,
  durationSeconds: null,
  score: null,
  maxScore: 10,
  correctCount: 0,
  wrongCount: 0,
  blankCount: 0,
  createdAt: new Date('2026-12-09T10:00:00.000Z'),
  updatedAt: new Date('2026-12-09T10:00:00.000Z'),
  answers: [],
  ...overrides,
});

describe('attempt domain', () => {
  it('allows only forward transitions', () => {
    expect(canTransitionAttempt('in_progress', 'submitted')).toBe(true);
    expect(canTransitionAttempt('submitted', 'graded')).toBe(true);
    expect(canTransitionAttempt('in_progress', 'graded')).toBe(false);
    expect(canTransitionAttempt('submitted', 'in_progress')).toBe(false);
    expect(() => assertValidTransition('graded', 'submitted')).toThrow();
  });

  it('enforces one active attempt and blocks editing after submit', () => {
    expect(() => assertNoActiveAttempt(attempt())).toThrow(
      expect.objectContaining({ code: 'CONFLICT' }),
    );
    expect(() => assertNoActiveAttempt(null)).not.toThrow();
    expect(() =>
      assertAttemptInProgress(attempt({ status: 'submitted' })),
    ).toThrow(expect.objectContaining({ code: 'ATTEMPT_SUBMITTED' }));
  });

  it('caps duration at the exam limit and never goes negative', () => {
    const started = new Date('2026-12-09T10:00:00.000Z');
    expect(
      attemptDurationSeconds(started, new Date(started.getTime() + 65_000)),
    ).toBe(65);
    expect(
      attemptDurationSeconds(
        started,
        new Date(started.getTime() + 3_600_000),
        30,
      ),
    ).toBe(1800);
    expect(
      attemptDurationSeconds(new Date(started.getTime() + 10_000), started),
    ).toBe(0);
  });

  it('computes a deadline only for timed exams, including the grace window', () => {
    const started = new Date('2026-12-09T10:00:00.000Z');
    expect(attemptDeadline(started, null)).toBeNull();
    expect(attemptDeadline(started, 30)?.toISOString()).toBe(
      '2026-12-09T10:30:30.000Z',
    );
    expect(attemptDeadline(started, 30, 0)?.toISOString()).toBe(
      '2026-12-09T10:30:00.000Z',
    );
    // Bad persisted values never produce a negative window.
    expect(attemptDeadline(started, -5, -10)?.toISOString()).toBe(
      '2026-12-09T10:00:00.000Z',
    );
  });

  it('expires strictly after the deadline and never for untimed exams', () => {
    const started = new Date('2026-12-09T10:00:00.000Z');
    const at = (seconds: number) =>
      new Date(started.getTime() + seconds * 1000);
    const record = attempt({ startedAt: started });

    expect(isAttemptExpired(record, 30, at(29 * 60))).toBe(false);
    // Exactly duration + grace is still accepted; one second later is not.
    expect(isAttemptExpired(record, 30, at(30 * 60 + 30))).toBe(false);
    expect(isAttemptExpired(record, 30, at(30 * 60 + 31))).toBe(true);
    expect(isAttemptExpired(record, 30, at(31 * 60))).toBe(true);
    // No duration means untimed: never expired.
    expect(isAttemptExpired(record, null, at(10 * 3600))).toBe(false);
  });

  it('caps a single autosave at 100 answers and allows an empty no-op', () => {
    const answers = Array.from({ length: 101 }, (_, index) => ({
      examQuestionId: `q-${index}`,
    }));
    expect(() => assertAnswerCount([])).not.toThrow();
    expect(() => assertAnswerCount(answers.slice(0, 100))).not.toThrow();
    expect(() => assertAnswerCount(answers)).toThrow(
      expect.objectContaining({ code: 'VALIDATION' }),
    );
  });
});
