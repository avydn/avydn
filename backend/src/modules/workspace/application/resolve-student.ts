import type { AuthUser } from '../../../common/auth';
import { ProfileDomainError } from '../../profile/domain/profile.errors';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { WorkspaceDomainError } from '../domain/workspace.errors';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveTaskStudentId(
  profiles: ProfileFacade,
  authUser: AuthUser,
  studentId: string | undefined,
): Promise<string> {
  if (studentId && !UUID_RE.test(studentId)) {
    throw new WorkspaceDomainError('VALIDATION', 'شناسه دانش‌آموز معتبر نیست.');
  }

  if (authUser.role === 'student') {
    if (studentId && studentId !== authUser.id) {
      throw new WorkspaceDomainError(
        'FORBIDDEN',
        'دانش‌آموز فقط می‌تواند تسک‌های خودش را ببیند.',
      );
    }
    return authUser.id;
  }

  if (authUser.role === 'parent') {
    if (!studentId) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        'شناسه دانش‌آموز برای ولی الزامی است.',
      );
    }
    try {
      await profiles.requireLinkedChild(authUser, studentId);
    } catch (error) {
      rethrowProfileError(error);
    }
    return studentId;
  }

  throw new WorkspaceDomainError(
    'FORBIDDEN',
    'فقط دانش‌آموز یا ولی می‌تواند تسک‌ها را مدیریت کند.',
  );
}

export function rethrowProfileError(error: unknown): never {
  if (error instanceof ProfileDomainError) {
    throw new WorkspaceDomainError(
      error.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'FORBIDDEN',
      error.message,
    );
  }
  throw error;
}

export async function assertCanAccessTask(
  profiles: ProfileFacade,
  authUser: AuthUser,
  studentId: string,
): Promise<void> {
  await resolveTaskStudentId(
    profiles,
    authUser,
    authUser.role === 'student' ? undefined : studentId,
  );
  if (authUser.role === 'student' && studentId !== authUser.id) {
    throw new WorkspaceDomainError('FORBIDDEN', 'دسترسی به این تسک مجاز نیست.');
  }
}
