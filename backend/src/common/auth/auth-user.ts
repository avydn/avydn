/** Authenticated principal attached to the request (Identity contract). */
export type AuthUserRole =
  'student' | 'parent' | 'teacher' | 'school_admin' | 'platform_admin';

export type AuthUser = {
  id: string;
  role: AuthUserRole;
  email: string | null;
  status: string;
};

export const AUTH_USER_KEY = 'authUser';
