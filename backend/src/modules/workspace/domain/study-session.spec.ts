import {
  hasOverlap,
  validateStudySession,
  type StudySessionRecord,
} from './study-session';
import { WorkspaceDomainError } from './workspace.errors';

function expectDomainError(fn: () => unknown, message: RegExp) {
  try {
    fn();
    throw new Error('expected a WorkspaceDomainError');
  } catch (error) {
    expect(error).toBeInstanceOf(WorkspaceDomainError);
    expect((error as WorkspaceDomainError).message).toMatch(message);
  }
}

function session(
  overrides: Partial<StudySessionRecord> = {},
): StudySessionRecord {
  const startedAt = new Date('2026-12-08T10:00:00.000Z');
  return {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    studentId: '11111111-1111-1111-1111-111111111111',
    subject: 'math',
    topic: null,
    taskId: null,
    startedAt,
    endedAt: new Date('2026-12-08T10:30:00.000Z'),
    durationMinutes: 30,
    focusScore: null,
    source: 'manual',
    note: null,
    createdAt: startedAt,
    updatedAt: startedAt,
    ...overrides,
  };
}

describe('validateStudySession', () => {
  it('accepts a duration-only payload', () => {
    const result = validateStudySession({
      subject: 'math',
      startedAt: '2026-12-08T10:00:00.000Z',
      durationMinutes: 45,
    });
    expect(result.durationMinutes).toBe(45);
    expect(result.endedAt).toBeNull();
    expect(result.source).toBe('manual');
  });

  it('derives the duration from endedAt', () => {
    const result = validateStudySession({
      subject: 'math',
      startedAt: '2026-12-08T10:00:00.000Z',
      endedAt: '2026-12-08T11:00:00.000Z',
    });
    expect(result.durationMinutes).toBe(60);
  });

  it('accepts duration and endedAt when they agree within a minute', () => {
    expect(() =>
      validateStudySession({
        subject: 'math',
        startedAt: '2026-12-08T10:00:00.000Z',
        endedAt: '2026-12-08T10:30:20.000Z',
        durationMinutes: 30,
      }),
    ).not.toThrow();
  });

  it('rejects duration and endedAt that disagree', () => {
    expectDomainError(
      () =>
        validateStudySession({
          subject: 'math',
          startedAt: '2026-12-08T10:00:00.000Z',
          endedAt: '2026-12-08T11:00:00.000Z',
          durationMinutes: 30,
        }),
      /هم‌خوانی ندارد/,
    );
  });

  it('rejects a missing duration and end time', () => {
    expectDomainError(
      () =>
        validateStudySession({
          subject: 'math',
          startedAt: '2026-12-08T10:00:00.000Z',
        }),
      /مدت مطالعه یا زمان پایان/,
    );
  });

  it('rejects an end before the start', () => {
    expectDomainError(
      () =>
        validateStudySession({
          subject: 'math',
          startedAt: '2026-12-08T10:00:00.000Z',
          endedAt: '2026-12-08T09:00:00.000Z',
        }),
      /بعد از زمان شروع/,
    );
  });

  it.each([0, 1441])('rejects duration %s', (durationMinutes) => {
    expectDomainError(
      () =>
        validateStudySession({
          subject: 'math',
          startedAt: '2026-12-08T10:00:00.000Z',
          durationMinutes,
        }),
      /مدت مطالعه باید بین/,
    );
  });

  it('rejects an unknown subject', () => {
    expectDomainError(
      () =>
        validateStudySession({
          subject: 'astrology',
          startedAt: '2026-12-08T10:00:00.000Z',
          durationMinutes: 10,
        }),
      /درس انتخاب‌شده/,
    );
  });

  it('rejects long topic/note and bad focus/source', () => {
    expectDomainError(
      () =>
        validateStudySession({
          subject: 'math',
          startedAt: '2026-12-08T10:00:00.000Z',
          durationMinutes: 10,
          topic: 'x'.repeat(121),
        }),
      /موضوع/,
    );
    expectDomainError(
      () =>
        validateStudySession({
          subject: 'math',
          startedAt: '2026-12-08T10:00:00.000Z',
          durationMinutes: 10,
          note: 'x'.repeat(501),
        }),
      /یادداشت/,
    );
    expectDomainError(
      () =>
        validateStudySession({
          subject: 'math',
          startedAt: '2026-12-08T10:00:00.000Z',
          durationMinutes: 10,
          focusScore: 6,
        }),
      /تمرکز/,
    );
    expectDomainError(
      () =>
        validateStudySession({
          subject: 'math',
          startedAt: '2026-12-08T10:00:00.000Z',
          durationMinutes: 10,
          source: 'task' as never,
        }),
      /منبع ثبت مطالعه/,
    );
  });
});

describe('hasOverlap', () => {
  const existing = session({
    startedAt: new Date('2026-12-08T10:00:00.000Z'),
    endedAt: new Date('2026-12-08T11:00:00.000Z'),
    durationMinutes: 60,
  });

  it('detects an intersecting window', () => {
    expect(
      hasOverlap(
        {
          startedAt: new Date('2026-12-08T10:30:00.000Z'),
          endedAt: null,
          durationMinutes: 20,
        },
        [existing],
      ),
    ).toBe(true);
  });

  it('allows adjacent sessions', () => {
    expect(
      hasOverlap(
        {
          startedAt: new Date('2026-12-08T11:00:00.000Z'),
          endedAt: null,
          durationMinutes: 20,
        },
        [existing],
      ),
    ).toBe(false);
  });

  it('ignores the excluded session id', () => {
    expect(hasOverlap(existing, [existing], existing.id)).toBe(false);
  });
});
