import type { AuthUser } from '../../../common/auth';
import type { ProgressDashboard } from '../domain/build-progress';
import {
  normalizeDashboardPrefs,
  type DashboardPrefs,
} from '../domain/dashboard-prefs';
import type { RankEstimateView } from '../domain/desktop';
import { GetDesktopUseCase } from './get-desktop.use-case';

const STUDENT: AuthUser = {
  id: '11111111-1111-1111-1111-111111111111',
  role: 'student',
  email: 'student@novis.app',
  status: 'active',
};
const PARENT: AuthUser = { ...STUDENT, role: 'parent' };
const SNAPSHOT = {
  id: STUDENT.id,
  fullName: 'آوا محمدی',
  grade: 9,
  track: null,
  subjects: ['math'],
  inviteCode: 'NOVIS-9A2K',
};

const PROGRESS = {
  streakDays: 4,
  overallScore: 72,
  weeklyDelta: 3,
  weakTopics: [
    {
      id: 'math:معادله',
      subject: 'math',
      topic: 'معادله',
      mastery: 30,
      trend: 'down' as const,
      suggestion: 'مرور تمرین',
      chatPrompt: 'معادله درجه دو را توضیح بده',
    },
  ],
  weeklyTrend: [{ weekLabel: 'این هفته', score: 72, peerAverage: 60 }],
} as ProgressDashboard;

const TASKS = {
  items: [
    {
      id: 'task-1',
      title: 'تمرین ریاضی',
      subject: 'math',
      dueDate: new Date('2026-12-08T00:00:00.000Z'),
      estimatedMinutes: 30,
      priority: 'normal',
      status: 'todo',
      kind: 'study',
    },
  ],
  summary: { overdue: 1, dueToday: 1, estimatedMinutesToday: 30 },
};

const OVERVIEW = {
  minutesToday: 45,
  weekMinutes: 180,
  targetMinutes: 700,
  streakDays: 4,
};

function prefs(): DashboardPrefs {
  return normalizeDashboardPrefs({
    widgets: [
      { id: 'studyToday', visible: true, order: 0 },
      { id: 'greeting', visible: true, order: 1 },
    ],
  });
}

function makeUseCase(
  overrides: {
    overview?: () => Promise<typeof OVERVIEW>;
    tasks?: () => Promise<typeof TASKS>;
    progress?: () => Promise<ProgressDashboard>;
    lastExam?: () => Promise<{
      attemptId: string;
      examTitle: string;
      score: number;
      maxScore: number;
      at: string;
    } | null>;
    nextExam?: () => Promise<{
      examId: string;
      title: string;
      subject: string;
      startsAt: null;
    } | null>;
    rank?: () => Promise<RankEstimateView>;
  } = {},
) {
  const profiles = {
    studentSnapshot: jest.fn().mockResolvedValue(SNAPSHOT),
  };
  const workspace = {
    getStudyOverview: jest.fn(
      overrides.overview ?? (() => Promise.resolve(OVERVIEW)),
    ),
    listTasks: jest.fn(overrides.tasks ?? (() => Promise.resolve(TASKS))),
  };
  const assemble = {
    execute: jest.fn(overrides.progress ?? (() => Promise.resolve(PROGRESS))),
  };
  const getPrefs = { execute: jest.fn().mockResolvedValue(prefs()) };
  const exams = {
    getLastExamScore: jest.fn(
      overrides.lastExam ??
        (() =>
          Promise.resolve({
            attemptId: 'attempt-1',
            examTitle: 'آزمون ریاضی',
            score: 17,
            maxScore: 20,
            at: '2026-12-08T10:00:00.000Z',
          })),
    ),
    getNextExamForStudent: jest.fn(
      overrides.nextExam ??
        (() =>
          Promise.resolve({
            examId: 'exam-1',
            title: 'آزمون بعدی',
            subject: 'math',
            startsAt: null,
          })),
    ),
  };
  const rank = overrides.rank
    ? { execute: jest.fn(overrides.rank) }
    : undefined;
  const useCase = new GetDesktopUseCase(
    profiles as never,
    workspace as never,
    assemble as never,
    getPrefs as never,
    exams as never,
    undefined,
    rank as never,
  );
  return { useCase, profiles, workspace, assemble, getPrefs, exams, rank };
}

describe('GetDesktopUseCase', () => {
  it('assembles one payload ordered by server preferences', async () => {
    const { useCase } = makeUseCase();
    const result = await useCase.execute(STUDENT);

    expect(result.student).toEqual({
      id: STUDENT.id,
      fullName: SNAPSHOT.fullName,
      grade: 9,
      track: null,
    });
    expect(result.prefs.widgets[0]).toMatchObject({
      id: 'studyToday',
      order: 0,
    });
    expect(result.widgets.studyToday).toEqual({
      minutes: 45,
      targetMinutes: 700,
      weekMinutes: 180,
    });
    expect(result.widgets.todayTasks?.overdue).toBe(1);
    expect(result.widgets.greeting.streakDays).toBe(4);
    expect(result.widgets.tutorQuickAsk.suggestedPrompts).toEqual([
      'معادله درجه دو را توضیح بده',
    ]);
    expect(result.availability.studyToday).toBe('ok');
    expect(result.availability.greeting).toBe('ok');
  });

  it('isolates a failed study source from the rest of the desktop', async () => {
    const { useCase } = makeUseCase({
      overview: () => Promise.reject(new Error('study repository down')),
    });
    const result = await useCase.execute(STUDENT);

    expect(result.widgets.studyToday).toBeNull();
    expect(result.availability.studyToday).toBe('unavailable');
    expect(result.widgets.todayTasks?.items).toHaveLength(1);
    expect(result.availability.todayTasks).toBe('ok');
    expect(result.widgets.greeting.overallScore).toBe(72);
    expect(result.availability.greeting).toBe('ok');
  });

  it('isolates a failed tasks source and a failed progress source', async () => {
    const { useCase } = makeUseCase({
      tasks: () => Promise.reject(new Error('tasks repository down')),
      progress: () => Promise.reject(new Error('tutor down')),
    });
    const result = await useCase.execute(STUDENT);

    expect(result.widgets.todayTasks).toBeNull();
    expect(result.availability.todayTasks).toBe('unavailable');
    expect(result.widgets.weakTopics).toEqual([]);
    expect(result.widgets.weeklyTrend).toEqual([]);
    expect(result.widgets.tutorQuickAsk.suggestedPrompts).toEqual([]);
    expect(result.availability.weakTopics).toBe('unavailable');
    expect(result.availability.weeklyTrend).toBe('unavailable');
    expect(result.availability.tutorQuickAsk).toBe('unavailable');
    expect(result.widgets.studyToday?.minutes).toBe(45);
    expect(result.availability.studyToday).toBe('ok');
  });

  it('serves real exam widgets and keeps the remaining future ones unavailable', async () => {
    const { useCase } = makeUseCase();
    const result = await useCase.execute(STUDENT);

    expect(result.widgets.nextExam).toEqual({
      examId: 'exam-1',
      title: 'آزمون بعدی',
      subject: 'math',
      startsAt: null,
    });
    expect(result.widgets.lastExamScore).toEqual({
      attemptId: 'attempt-1',
      examTitle: 'آزمون ریاضی',
      score: 17,
      maxScore: 20,
      at: '2026-12-08T10:00:00.000Z',
    });
    expect(result.availability.nextExam).toBe('ok');
    expect(result.availability.lastExamScore).toBe('ok');
    expect(result.widgets.activePlan).toBeNull();
    expect(result.widgets.rankEstimate).toBeNull();
    expect(result.availability.activePlan).toBe('unavailable');
    expect(result.availability.rankEstimate).toBe('unavailable');
    expect(result.availability.messagesUnread).toBe('unavailable');
  });

  it('treats an empty exam state as ok and a failed exam source as unavailable', async () => {
    const empty = makeUseCase({
      lastExam: () => Promise.resolve(null),
      nextExam: () => Promise.resolve(null),
    });
    const emptyResult = await empty.useCase.execute(STUDENT);
    expect(emptyResult.widgets.nextExam).toBeNull();
    expect(emptyResult.widgets.lastExamScore).toBeNull();
    expect(emptyResult.availability.nextExam).toBe('ok');
    expect(emptyResult.availability.lastExamScore).toBe('ok');

    const failed = makeUseCase({
      lastExam: () => Promise.reject(new Error('exam db down')),
      nextExam: () => Promise.reject(new Error('exam db down')),
    });
    const failedResult = await failed.useCase.execute(STUDENT);
    expect(failedResult.widgets.nextExam).toBeNull();
    expect(failedResult.widgets.lastExamScore).toBeNull();
    expect(failedResult.availability.nextExam).toBe('unavailable');
    expect(failedResult.availability.lastExamScore).toBe('unavailable');
    expect(failedResult.availability.studyToday).toBe('ok');
  });

  it('marks rank unavailable when the rank use case rejects', async () => {
    const { useCase, rank } = makeUseCase({
      rank: () => Promise.reject(new Error('rank repository down')),
    });
    const result = await useCase.execute(STUDENT);

    expect(rank?.execute).toHaveBeenCalled();
    expect(result.widgets.rankEstimate).toBeNull();
    expect(result.availability.rankEstimate).toBe('unavailable');
    expect(result.availability.studyToday).toBe('ok');
    expect(result.availability.greeting).toBe('ok');
  });

  it('marks rank ok when the rank use case resolves without an estimate', async () => {
    const disabled: RankEstimateView = {
      enabled: false,
      reason: 'disabled',
      required: {},
    };
    const { useCase } = makeUseCase({ rank: () => Promise.resolve(disabled) });
    const result = await useCase.execute(STUDENT);

    expect(result.widgets.rankEstimate).toEqual(disabled);
    expect(result.availability.rankEstimate).toBe('ok');
  });

  it('denies a parent', async () => {
    const { useCase } = makeUseCase();
    await expect(useCase.execute(PARENT)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });
});
