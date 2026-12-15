import type { AuthUser } from '../../../common/auth';
import { ProfileDomainError } from '../../profile/domain/profile.errors';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { ExamDomainError } from '../domain/exam.errors';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ExamOwnerContext = {
  ownerStudentId: string | null;
};

/**
 * Resolves who the exam is “for” and whether the caller may create/list it.
 * Teacher / school_admin / platform_admin keep personal archives (no student owner).
 */
export async function resolveExamOwner(
  profiles: ProfileFacade,
  authUser: AuthUser,
  studentId: string | undefined,
): Promise<ExamOwnerContext> {
  if (studentId && !UUID_RE.test(studentId)) {
    throw new ExamDomainError('VALIDATION', 'شناسه دانش‌آموز معتبر نیست.');
  }

  if (authUser.role === 'student') {
    if (studentId && studentId !== authUser.id) {
      throw new ExamDomainError(
        'FORBIDDEN',
        'دانش‌آموز فقط می‌تواند آزمون خودش را بسازد.',
      );
    }
    return { ownerStudentId: authUser.id };
  }

  if (authUser.role === 'parent') {
    if (!studentId) {
      throw new ExamDomainError(
        'VALIDATION',
        'شناسه دانش‌آموز برای ولی الزامی است.',
      );
    }
    try {
      await profiles.requireLinkedChild(authUser, studentId);
    } catch (error) {
      rethrowProfileError(error);
    }
    return { ownerStudentId: studentId };
  }

  if (
    authUser.role === 'teacher' ||
    authUser.role === 'school_admin' ||
    authUser.role === 'platform_admin'
  ) {
    return { ownerStudentId: null };
  }

  throw new ExamDomainError('FORBIDDEN', 'نقش شما مجاز به ساخت آزمون نیست.');
}

export function assertCanAccessExam(
  profiles: ProfileFacade,
  authUser: AuthUser,
  exam: { creatorUserId: string; ownerStudentId: string | null },
): void {
  if (exam.creatorUserId === authUser.id) return;

  if (
    authUser.role === 'parent' &&
    exam.ownerStudentId &&
    exam.creatorUserId !== authUser.id
  ) {
    // Parents only see exams they created (for linked children).
    throw new ExamDomainError('FORBIDDEN', 'دسترسی به این آزمون مجاز نیست.');
  }

  if (authUser.role === 'student' && exam.ownerStudentId === authUser.id) {
    // Student may open exams created for them (e.g. by parent).
    return;
  }

  void profiles;
  throw new ExamDomainError('FORBIDDEN', 'دسترسی به این آزمون مجاز نیست.');
}

export function rethrowProfileError(error: unknown): never {
  if (error instanceof ProfileDomainError) {
    throw new ExamDomainError(
      error.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'FORBIDDEN',
      error.message,
    );
  }
  throw error;
}

export function canSeeAnswerKey(role: AuthUser['role']): boolean {
  return (
    role === 'teacher' || role === 'school_admin' || role === 'platform_admin'
  );
}
