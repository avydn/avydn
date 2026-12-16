import type { AuthUser } from '../../../common/auth';
import type { ProfileFacade } from '../../profile/application/profile.facade';
import type { StudentSnapshotRecord } from '../../profile/infrastructure/persistence/profile.repository';
import type { ExamAttemptRecord } from '../domain/attempt';
import type { ExamRecord } from '../domain/exam';
import type { ExamRepository } from '../infrastructure/persistence/exam.repository';
import { InMemoryExamAttemptRepository } from '../testing/in-memory-exam-attempt.repository';
import { ListExamAttemptsUseCase } from './list-exam-attempts.use-case';

const EXAM_ID = 'exam-1';
const TEACHER_ID = '33333333-3333-3333-3333-333333333333';

const teacher: AuthUser = {
  id: TEACHER_ID,
  role: 'teacher',
  email: 'teacher@novis.app',
  status: 'active',
};

const exam: ExamRecord = {
  id: EXAM_ID,
  creatorUserId: TEACHER_ID,
  ownerStudentId: null,
  title: 'آزمون ریاضی',
  grade: 9,
  subject: 'math',
  topic: null,
  difficulty: null,
  status: 'ready',
  questionCount: 2,
  includeAnswerKey: false,
  access: 'public',
  durationMinutes: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  questions: [],
};

function attempt(
  id: string,
  studentId: string,
  day: number,
): ExamAttemptRecord {
  const at = new Date(`2026-01-0${day}T08:00:00.000Z`);
  return {
    id,
    examId: EXAM_ID,
    studentId,
    status: 'submitted',
    startedAt: at,
    submittedAt: at,
    gradedAt: at,
    durationSeconds: 60,
    score: 5,
    maxScore: 10,
    correctCount: 1,
    wrongCount: 0,
    blankCount: 0,
    createdAt: at,
    updatedAt: at,
    answers: [],
  };
}

function snapshot(id: string, fullName: string | null): StudentSnapshotRecord {
  return {
    id,
    fullName,
    grade: 9,
    track: null,
    subjects: ['math'],
    inviteCode: null,
  };
}

describe('ListExamAttemptsUseCase pagination + batch snapshots (#28)', () => {
  let attempts: InMemoryExamAttemptRepository;
  let exams: ExamRepository;
  let studentSnapshot: jest.Mock;
  let studentSnapshots: jest.Mock;
  let profiles: ProfileFacade;
  let useCase: ListExamAttemptsUseCase;

  beforeEach(() => {
    attempts = new InMemoryExamAttemptRepository();
    // Descending startedAt order: att-5, att-4, att-3, att-2, att-1.
    attempts.seed(attempt('att-1', 'student-d', 1));
    attempts.seed(attempt('att-2', 'student-c', 2));
    attempts.seed(attempt('att-3', 'student-b', 3));
    attempts.seed(attempt('att-4', 'student-a', 4));
    attempts.seed(attempt('att-5', 'student-a', 5));

    exams = {
      findById: jest.fn((id: string) =>
        Promise.resolve(id === EXAM_ID ? exam : null),
      ),
    } as unknown as ExamRepository;

    studentSnapshot = jest.fn(() =>
      Promise.reject(new Error('must not be called')),
    );
    studentSnapshots = jest.fn((ids: string[]) => {
      const byId = new Map([
        ['student-a', snapshot('student-a', 'آوا محمدی')],
        ['student-b', snapshot('student-b', 'بهار احمدی')],
        ['student-d', snapshot('student-d', '   ')],
      ]);
      // student-c has no snapshot: omitted, like a missing student row.
      return Promise.resolve(
        new Map(
          ids
            .map((id) => byId.get(id))
            .filter((row): row is StudentSnapshotRecord => Boolean(row))
            .map((row) => [row.id, row]),
        ),
      );
    });
    profiles = {
      studentSnapshot,
      studentSnapshots,
    } as unknown as ProfileFacade;
    useCase = new ListExamAttemptsUseCase(exams, attempts, profiles);
  });

  it('returns the middle page with total from count, batching page snapshots once', async () => {
    const listForExamSpy = jest.spyOn(attempts, 'listForExam');
    const pagedSpy = jest.spyOn(attempts, 'listForExamPaged');
    const countSpy = jest.spyOn(attempts, 'countForExam');

    const result = await useCase.execute(teacher, EXAM_ID, 2, 2);

    expect(result).toMatchObject({ page: 2, pageSize: 2, total: 5 });
    expect(result.items.map((item) => item.attemptId)).toEqual([
      'att-3',
      'att-2',
    ]);
    expect(result.items.map((item) => item.studentName)).toEqual([
      'بهار احمدی',
      'دانش\u200cآموز',
    ]);
    expect(listForExamSpy).not.toHaveBeenCalled();
    expect(pagedSpy).toHaveBeenCalledWith(EXAM_ID, { skip: 2, take: 2 });
    expect(countSpy).toHaveBeenCalledWith(EXAM_ID);
    expect(studentSnapshots).toHaveBeenCalledTimes(1);
    expect(studentSnapshots).toHaveBeenCalledWith(['student-b', 'student-c']);
    expect(studentSnapshot).not.toHaveBeenCalled();
  });

  it('returns the last partial page and dedupes repeated students in the batch', async () => {
    const first = await useCase.execute(teacher, EXAM_ID, 1, 2);
    expect(first.items.map((item) => item.attemptId)).toEqual([
      'att-5',
      'att-4',
    ]);
    expect(first.items.map((item) => item.studentName)).toEqual([
      'آوا محمدی',
      'آوا محمدی',
    ]);
    expect(studentSnapshots).toHaveBeenCalledWith(['student-a']);

    jest.clearAllMocks();
    const last = await useCase.execute(teacher, EXAM_ID, 3, 2);
    expect(last).toMatchObject({ page: 3, pageSize: 2, total: 5 });
    expect(last.items.map((item) => item.attemptId)).toEqual(['att-1']);
    // Whitespace-only name falls back to دانش‌آموز, as before.
    expect(last.items[0]?.studentName).toBe('دانش\u200cآموز');
  });

  it('returns an empty page beyond the end without a snapshot query', async () => {
    const result = await useCase.execute(teacher, EXAM_ID, 9, 2);
    expect(result).toMatchObject({ page: 9, pageSize: 2, total: 5 });
    expect(result.items).toEqual([]);
    expect(studentSnapshots).not.toHaveBeenCalled();
  });

  it('falls back to the generic student name when the batch lookup fails', async () => {
    studentSnapshots.mockRejectedValue(new Error('profile lookup failed'));
    const result = await useCase.execute(teacher, EXAM_ID, 1, 2);
    expect(result.total).toBe(5);
    expect(result.items.map((item) => item.studentName)).toEqual([
      'دانش\u200cآموز',
      'دانش\u200cآموز',
    ]);
  });
});
