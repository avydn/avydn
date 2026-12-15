import type { AuthUser } from './auth-user';

export type AccessErrorCode = 'FORBIDDEN' | 'NOT_FOUND';

/** Thrown by the shared role/ownership helpers; mapped by AccessDeniedExceptionFilter. */
export class AccessDeniedError extends Error {
  constructor(
    readonly code: AccessErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AccessDeniedError';
  }
}

const STAFF_ROLES: ReadonlySet<AuthUser['role']> = new Set([
  'teacher',
  'school_admin',
  'platform_admin',
]);

export function isStaffRole(role: AuthUser['role']): boolean {
  return STAFF_ROLES.has(role);
}

export function assertStudent(user: AuthUser): void {
  if (user.role !== 'student') {
    throw new AccessDeniedError(
      'FORBIDDEN',
      'این بخش فقط برای دانش‌آموز در دسترس است.',
    );
  }
}

export function assertStaff(user: AuthUser): void {
  if (!isStaffRole(user.role)) {
    throw new AccessDeniedError(
      'FORBIDDEN',
      'این بخش فقط برای کادر آموزشی در دسترس است.',
    );
  }
}

/**
 * Only the record owner may pass. Staff may pass only when the caller
 * explicitly allows it (builder/admin views), never by default.
 */
export function assertResourceOwner(
  user: AuthUser,
  ownerId: string,
  options: { allowStaff?: boolean } = {},
): void {
  if (user.id === ownerId) return;
  if (options.allowStaff && isStaffRole(user.role)) return;
  throw new AccessDeniedError('FORBIDDEN', 'دسترسی به این منبع مجاز نیست.');
}
