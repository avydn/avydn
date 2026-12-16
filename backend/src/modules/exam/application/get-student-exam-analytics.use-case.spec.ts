import type { AuthUser } from '../../../common/auth';
import type { ProfileFacade } from '../../profile/application/profile.facade';
import type { ExamAttemptRecord } from '../domain/attempt';
import type { ExamRecord } from '../domain/exam';
import type { ExamRepository } from '../infrastructure/persistence/exam.repository';
import { InMemoryExamAttemptRepository } from '../testing/in-memory-exam-attempt.repository';
import { GetStudentExamAnalyticsUseCase } from './get-student-exam-analytics.use-case';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';

const student: AuthUser = {
  id: STUDENT_ID,
  role: 'student',
  email: 'student@novis.app',
  status: 'active',
};

function examRecord(id: string, title: string, subject: string): ExamRecord {
  const now = new Date('2026-01-01T00:00:00.000Z');
  return {
    id,
    creatorUserId: '33333333-3333-3333-3333-333333333333',
    ownerStudentId: null,
    title,
    grade: 9,
    subject,
    topic: null,
    difficulty: null,
    status: 'ready',
    questionCount: 1,
    includeAnswerKey: false,
    access: 'public',
    durationMinutes: null,
    createdAt: now,
    updatedAt: now,
    questions: [],
  };
}

function attempt(
  id: string,
  examId: string,
  startedAt: string,
  score: number,
): ExamAttemptRecord {
  const at = new Date(startedAt);
  return {
    id,
    examId,
    studentId: STUDENT_ID,
    status: 'submitted',
    startedAt: at,
    submittedAt: at,
    gradedAt: at,
    durationSeconds: null,
    score,
    maxScore: 100,
    correctCount: 0,
    wrongCount: 0,
    blankCount: 0,
    createdAt: at,
    updatedAt: at,
    answers: [],
  };
}

describe('GetStudentExamAnalyticsUseCase trend subjects (#21)', () => {
  it('returns the exam subject on every trend row, falling back to سایر', async () => {
    const examsById = new Map([
      ['exam-math', examRecord('exam-math', 'آزمون ریاضی', 'math')],
      ['exam-science', examRecord('exam-science', 'آزمون علوم', 'science')],
    ]);
    const exams = {
      findById: jest.fn((id: string) =>
        Promise.resolve(examsById.get(id) ?? null),
      ),
    } as unknown as ExamRepository;
    const attempts = new InMemoryExamAttemptRepository();
    attempts.seed(attempt('a1', 'exam-math', '2026-01-10T08:00:00.000Z', 40));
    attempts.seed(
      attempt('a2', 'exam-science', '2026-01-12T08:00:00.000Z', 90),
    );
    // Exam deleted after the attempt: same fallback as subjects aggregation.
    attempts.seed(attempt('a3', 'exam-gone', '2026-01-20T08:00:00.000Z', 50));
    const profiles = {} as unknown as ProfileFacade;
    const useCase = new GetStudentExamAnalyticsUseCase(
      exams,
      attempts,
      profiles,
    );

    const analytics = await useCase.execute(student, {
      studentId: STUDENT_ID,
      from: '2026-01-01',
      to: '2026-03-31',
    });

    expect(analytics.trend.map((point) => point.subject)).toEqual([
      'math',
      'science',
      'سایر',
    ]);
    expect(analytics.subjects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ subject: 'math', attempts: 1 }),
        expect.objectContaining({ subject: 'science', attempts: 1 }),
        expect.objectContaining({ subject: 'سایر', attempts: 1 }),
      ]),
    );
  });
});
