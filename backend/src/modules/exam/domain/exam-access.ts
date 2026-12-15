import type { AuthUser } from '../../../common/auth';
import type { ExamRecord } from './exam';
import { ExamDomainError } from './exam.errors';
import { canManageQuestionBank } from './question-access';

export type CohortSnapshot = { grade: number | null; track: string | null };

export type TakeExamContext = {
  authUser: AuthUser;
  exam: Pick<
    ExamRecord,
    | 'creatorUserId'
    | 'ownerStudentId'
    | 'grade'
    | 'access'
    | 'status'
    | 'questionCount'
    | 'questions'
  >;
  /** Snapshot of the calling student. */
  student: CohortSnapshot;
  /** Snapshot of the exam's intended student, when one is recorded. */
  intendedStudent: CohortSnapshot | null;
};

/**
 * owner → only the intended student; cohort → same grade (and the intended
 * student's track when known); public → any student. Teachers can prepare
 * exams, but only students take them so attempt responses never carry keys.
 */
export function assertCanTakeExam(context: TakeExamContext): void {
  const { authUser, exam, student, intendedStudent } = context;
  if (authUser.role !== 'student') {
    throw new ExamDomainError(
      'FORBIDDEN',
      'شرکت در آزمون فقط برای دانش\u200cآموزان مجاز است.',
    );
  }
  if (exam.status !== 'ready' || exam.questionCount < 1) {
    throw new ExamDomainError('VALIDATION', 'آزمون قابل شرکت نیست.');
  }

  if (exam.access === 'owner') {
    if (exam.ownerStudentId !== authUser.id) {
      throw new ExamDomainError('FORBIDDEN', 'دسترسی به این آزمون مجاز نیست.');
    }
    return;
  }

  if (exam.access === 'cohort') {
    if (student.grade !== exam.grade) {
      throw new ExamDomainError(
        'FORBIDDEN',
        'این آزمون مربوط به پایه دیگری است.',
      );
    }
    if (
      intendedStudent?.track != null &&
      (student.track == null || student.track !== intendedStudent.track)
    ) {
      throw new ExamDomainError(
        'FORBIDDEN',
        'این آزمون مربوط به رشته دیگری است.',
      );
    }
  }
}

export function assertCanManageExamAttempts(
  authUser: AuthUser,
  exam: Pick<ExamRecord, 'creatorUserId'>,
): void {
  if (exam.creatorUserId === authUser.id) return;
  if (canManageQuestionBank(authUser.role)) {
    throw new ExamDomainError(
      'FORBIDDEN',
      'فقط سازنده آزمون می‌تواند تلاش‌های آن را ببیند.',
    );
  }
  throw new ExamDomainError('FORBIDDEN', 'دسترسی به این آزمون مجاز نیست.');
}
