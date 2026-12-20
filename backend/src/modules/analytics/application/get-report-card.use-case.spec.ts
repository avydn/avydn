import type { AuthUser } from '../../../common/auth';
import type { ExamFacade } from '../../exam/application/exam.facade';
import type { ProfileFacade } from '../../profile/application/profile.facade';
import type { WorkspaceFacade } from '../../workspace/application/workspace.facade';
import { GetReportCardUseCase } from './get-report-card.use-case';
import { EstimateRankUseCase } from './estimate-rank.use-case';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const PERIOD = { from: '2026-01-01', to: '2026-03-31' };

const student: AuthUser = {
  id: STUDENT_ID,
  role: 'student',
  email: 'student@novis.app',
  status: 'active',
};

type TrendRow = {
  attemptId: string;
  examTitle: string;
  subject: string;
  date: string;
  score: number;
  maxScore: number;
  percent: number;
};

function row(subject: string, percent: number, day: string): TrendRow {
  return {
    attemptId: `${subject}-${day}-${percent}`,
    examTitle: `آزمون ${subject}`,
    subject,
    date: day,
    score: percent,
    maxScore: 100,
    percent,
  };
}

function makeUseCase(
  analytics: Record<string, unknown>,
  study: { totalMinutes: number; dailyAverage: number; activeDays: number } = {
    totalMinutes: 1200,
    dailyAverage: 13,
    activeDays: 90,
  },
): GetReportCardUseCase {
  const profiles = {
    studentSnapshot: jest.fn(() =>
      Promise.resolve({
        id: STUDENT_ID,
        fullName: 'آوا محمدی',
        grade: 9,
        track: null,
        subjects: ['math', 'science', 'history'],
        inviteCode: 'NOVIS-9A2K',
      }),
    ),
    getStudyTarget: jest.fn(() => Promise.resolve(600)),
    requireLinkedChild: jest.fn(() => Promise.resolve({ id: STUDENT_ID })),
  } as unknown as ProfileFacade;
  const exams = {
    getStudentAnalytics: jest.fn(() => Promise.resolve(analytics)),
  } as unknown as ExamFacade;
  const workspace = {
    getStudyRange: jest.fn(() => Promise.resolve(study)),
  } as unknown as WorkspaceFacade;
  const estimate = {
    forStudent: jest.fn(() => Promise.resolve(null)),
  } as unknown as EstimateRankUseCase;
  return new GetReportCardUseCase(profiles, exams, workspace, estimate);
}

describe('GetReportCardUseCase per-subject trend (#21)', () => {
  it('computes each subject trend from its own attempts only', async () => {
    // Interleaved chronology: the global series [40, 90, 90, 40] is flat
    // across its halves, but math rises and science falls on their own rows.
    const useCase = makeUseCase({
      trend: [
        row('math', 40, '2026-01-10'),
        row('science', 90, '2026-01-12'),
        row('math', 90, '2026-02-10'),
        row('science', 40, '2026-02-12'),
      ],
      subjects: [
        { subject: 'math', averagePercent: 65, attempts: 2 },
        { subject: 'science', averagePercent: 65, attempts: 2 },
      ],
      topics: [],
    });

    const card = await useCase.execute(student, STUDENT_ID, PERIOD);

    expect(card.subjects).toEqual([
      { subject: 'math', averagePercent: 65, attempts: 2, trend: 'up' },
      { subject: 'science', averagePercent: 65, attempts: 2, trend: 'down' },
    ]);
  });

  it('marks subjects with insufficient per-subject data as flat', async () => {
    const useCase = makeUseCase({
      trend: [
        row('math', 40, '2026-01-10'),
        row('math', 90, '2026-02-10'),
        // One science attempt cannot form two halves.
        row('science', 95, '2026-01-15'),
      ],
      subjects: [
        { subject: 'math', averagePercent: 65, attempts: 2 },
        { subject: 'science', averagePercent: 95, attempts: 1 },
        // Listed subject with no trend rows at all.
        { subject: 'history', averagePercent: 50, attempts: 1 },
      ],
      topics: [],
    });

    const card = await useCase.execute(student, STUDENT_ID, PERIOD);

    expect(card.subjects).toEqual([
      { subject: 'math', averagePercent: 65, attempts: 2, trend: 'up' },
      { subject: 'science', averagePercent: 95, attempts: 1, trend: 'flat' },
      { subject: 'history', averagePercent: 50, attempts: 1, trend: 'flat' },
    ]);
  });

  it('carries the attempt subject onto report exams without changing shapes', async () => {
    const useCase = makeUseCase({
      trend: [row('math', 40, '2026-01-10'), row('science', 40, '2026-02-12')],
      subjects: [
        { subject: 'math', averagePercent: 40, attempts: 1 },
        { subject: 'science', averagePercent: 40, attempts: 1 },
      ],
      topics: [],
    });

    const card = await useCase.execute(student, STUDENT_ID, PERIOD);

    expect(card.exams.map((exam) => exam.subject)).toEqual(['math', 'science']);
    for (const subject of card.subjects) {
      expect(Object.keys(subject).sort()).toEqual([
        'attempts',
        'averagePercent',
        'subject',
        'trend',
      ]);
    }
  });

  it('propagates the study range active days and target (#234)', async () => {
    const useCase = makeUseCase(
      { trend: [], subjects: [], topics: [] },
      { totalMinutes: 615, dailyAverage: 9.92, activeDays: 61 },
    );

    const card = await useCase.execute(student, STUDENT_ID, PERIOD);

    expect(card.study.activeDays).toBe(61);
    expect(card.study.totalMinutes).toBe(615);
    expect(card.study.targetMinutes).toBe(600);
  });
});
