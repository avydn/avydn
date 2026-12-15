import type { AuthUser } from '../../../common/auth';
import { AccessDeniedError } from '../../../common/auth/access';
import type { LinkedChildRecord } from '../infrastructure/persistence/profile.repository';

export type LinkedChildLookup = {
  findLinkedChild(
    parentId: string,
    studentId: string,
  ): Promise<LinkedChildRecord | null>;
};

/**
 * A parent may act for a child only through a verified ParentStudentLink.
 * Missing and unverified links are both reported as NOT_FOUND so the
 * endpoint does not reveal whether the child exists.
 */
export async function assertParentOfVerifiedChild(
  lookup: LinkedChildLookup,
  user: AuthUser,
  studentId: string,
): Promise<LinkedChildRecord> {
  if (user.role !== 'parent') {
    throw new AccessDeniedError(
      'FORBIDDEN',
      'فقط ولی می‌تواند به اطلاعات فرزند دسترسی داشته باشد.',
    );
  }

  const child = await lookup.findLinkedChild(user.id, studentId);
  if (!child || !child.verifiedAt) {
    throw new AccessDeniedError('NOT_FOUND', 'فرزند متصل پیدا نشد.');
  }

  return child;
}
