import type { AuthUser } from './auth-user';
import {
  AccessDeniedError,
  assertResourceOwner,
  assertStaff,
  assertStudent,
  isStaffRole,
} from './access';

function user(role: AuthUser['role'], id = 'user-1'): AuthUser {
  return { id, role, email: null, status: 'active' };
}

describe('role access helpers', () => {
  it('assertStudent allows only students', () => {
    expect(() => assertStudent(user('student'))).not.toThrow();
    for (const role of [
      'parent',
      'teacher',
      'school_admin',
      'platform_admin',
    ] as const) {
      expect(() => assertStudent(user(role))).toThrow(AccessDeniedError);
    }
  });

  it('assertStaff allows staff roles only', () => {
    for (const role of ['teacher', 'school_admin', 'platform_admin'] as const) {
      expect(() => assertStaff(user(role))).not.toThrow();
      expect(isStaffRole(role)).toBe(true);
    }
    for (const role of ['student', 'parent'] as const) {
      expect(() => assertStaff(user(role))).toThrow(AccessDeniedError);
      expect(isStaffRole(role)).toBe(false);
    }
  });

  it('assertResourceOwner allows the owner', () => {
    expect(() =>
      assertResourceOwner(user('student', 'owner-1'), 'owner-1'),
    ).not.toThrow();
  });

  it('assertResourceOwner denies other users', () => {
    expect(() =>
      assertResourceOwner(user('student', 'other-1'), 'owner-1'),
    ).toThrow(AccessDeniedError);
  });

  it('assertResourceOwner denies staff unless explicitly allowed', () => {
    const teacher = user('teacher', 'teacher-1');
    expect(() => assertResourceOwner(teacher, 'owner-1')).toThrow(
      AccessDeniedError,
    );
    expect(() =>
      assertResourceOwner(teacher, 'owner-1', { allowStaff: true }),
    ).not.toThrow();
  });
});
