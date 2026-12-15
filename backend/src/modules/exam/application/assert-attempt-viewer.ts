import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { ExamDomainError } from '../domain/exam.errors';
import { rethrowProfileError } from './resolve-exam-owner';

/** The taker, or a verified parent of the taker, may read an attempt. */
export async function assertAttemptViewer(
  authUser: AuthUser,
  studentId: string,
  profiles: ProfileFacade,
): Promise<void> {
  if (authUser.id === studentId) return;
  if (authUser.role === 'parent') {
    try {
      await profiles.requireLinkedChild(authUser, studentId);
      return;
    } catch (error) {
      rethrowProfileError(error);
    }
  }
  throw new ExamDomainError('FORBIDDEN', 'دسترسی به این تلاش مجاز نیست.');
}
