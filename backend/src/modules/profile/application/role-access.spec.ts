import type { AuthUser } from '../../../common/auth';
import { AccessDeniedError } from '../../../common/auth/access';
import type { LinkedChildRecord } from '../infrastructure/persistence/profile.repository';
import {
  assertParentOfVerifiedChild,
  type LinkedChildLookup,
} from './role-access';

const PARENT_ID = '22222222-2222-2222-2222-222222222222';
const STUDENT_ID = '11111111-1111-1111-1111-111111111111';

function auth(role: AuthUser['role'], id = PARENT_ID): AuthUser {
  return { id, role, email: `${role}@novis.app`, status: 'active' };
}

function child(verifiedAt: Date | null): LinkedChildRecord {
  return {
    linkId: '33333333-3333-3333-3333-333333333333',
    studentId: STUDENT_ID,
    fullName: 'آوا',
    email: null,
    grade: 9,
    track: null,
    subjects: [],
    inviteCode: null,
    relation: 'parent',
    verifiedAt,
    linkedAt: new Date(),
  };
}

function lookup(result: LinkedChildRecord | null): LinkedChildLookup {
  return { findLinkedChild: () => Promise.resolve(result) };
}

describe('assertParentOfVerifiedChild', () => {
  it('denies non-parents', async () => {
    await expect(
      assertParentOfVerifiedChild(
        lookup(child(new Date())),
        auth('student'),
        STUDENT_ID,
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('reports a missing link as not found', async () => {
    await expect(
      assertParentOfVerifiedChild(lookup(null), auth('parent'), STUDENT_ID),
    ).rejects.toBeInstanceOf(AccessDeniedError);
    await expect(
      assertParentOfVerifiedChild(lookup(null), auth('parent'), STUDENT_ID),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('rejects an unverified link', async () => {
    await expect(
      assertParentOfVerifiedChild(
        lookup(child(null)),
        auth('parent'),
        STUDENT_ID,
      ),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'فرزند متصل پیدا نشد.',
    });
  });

  it('returns the child for a verified link', async () => {
    const result = await assertParentOfVerifiedChild(
      lookup(child(new Date())),
      auth('parent'),
      STUDENT_ID,
    );
    expect(result.studentId).toBe(STUDENT_ID);
  });
});
