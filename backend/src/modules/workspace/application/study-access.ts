import type { AuthUser } from '../../../common/auth';
import { addDayKey, tehranDayKey } from '../domain/dates';
import {
  hasOverlap,
  sessionWindow,
  type StudySessionRecord,
} from '../domain/study-session';
import { WorkspaceDomainError } from '../domain/workspace.errors';
import type { StudySessionRepository } from '../infrastructure/persistence/study-session.repository';

export function assertStudyStudent(user: AuthUser): string {
  if (user.role !== 'student') {
    throw new WorkspaceDomainError(
      'FORBIDDEN',
      'این بخش فقط برای دانش‌آموز در دسترس است.',
    );
  }
  return user.id;
}

export function assertOwnedSession(
  user: AuthUser,
  session: StudySessionRecord | null,
): StudySessionRecord {
  assertStudyStudent(user);
  if (!session || session.studentId !== user.id) {
    throw new WorkspaceDomainError('NOT_FOUND', 'جلسه مطالعه پیدا نشد.');
  }
  return session;
}

/** Checks overlap against sessions around the candidate window. */
export async function overlapFor(
  repository: StudySessionRepository,
  studentId: string,
  candidate: Parameters<typeof sessionWindow>[0],
  excludeId?: string,
): Promise<boolean> {
  const window = sessionWindow(candidate);
  const from = addDayKey(tehranDayKey(new Date(window.start)), -1);
  const to = addDayKey(tehranDayKey(new Date(window.end)), 1);
  const existing = await repository.listRange(studentId, from, to);
  return hasOverlap(candidate, existing, excludeId);
}
