export type {
  AcademicTrack,
  Grade,
  SubjectId,
} from "@/lib/curriculum";

export {
  ACADEMIC_TRACKS,
  CYCLE_ORDER,
  GRADES,
  GRADE_COVERAGE_DETAIL,
  GRADE_COVERAGE_LABEL,
  SUBJECTS,
  TEXTBOOKS,
  getSubjectsForGrade,
  getTextbooksForGrade,
  gradesByCycle,
  requiresTrack,
} from "@/lib/curriculum";

import type { AcademicTrack, Grade, SubjectId } from "@/lib/curriculum";

export type UserRole =
  | "student"
  | "parent"
  | "teacher"
  | "school_admin"
  | "platform_admin";

export type UserProfile = {
  fullName: string;
  phone?: string;
  grade?: Grade;
  /** رشته متوسطه دوم (پایه‌های ۱۰ تا ۱۲) */
  track?: AcademicTrack;
  subjects: SubjectId[];
  /** Student-owned shareable code for parent linking. */
  inviteCode?: string;
  /** Parent-entered code that links to a child account. */
  childInviteCode?: string;
  /**
   * Parent-side mapped children only: false while the student has not yet
   * approved the link (#23), true once approved.
   */
  linkVerified?: boolean;
  completed: boolean;
};

export type User = {
  id: string;
  email: string;
  role: UserRole;
  emailVerified: boolean;
  profile: UserProfile;
  createdAt: string;
};

export type Session = {
  token: string;
  refreshToken: string;
  expiresAt: number;
  user: User;
};

export type AuthCredentials = {
  email: string;
  password: string;
};

export type RegisterInput = AuthCredentials & {
  role: UserRole;
  fullName: string;
  acceptedTerms: boolean;
  parentalConsent?: boolean;
};

export type UpdateProfileInput = {
  fullName: string;
  phone?: string;
  grade?: Grade;
  track?: AcademicTrack;
  subjects: SubjectId[];
  childInviteCode?: string;
};

export type AuthErrorCode =
  | "INVALID_CREDENTIALS"
  | "EMAIL_TAKEN"
  | "WEAK_PASSWORD"
  | "NOT_FOUND"
  | "UNAUTHORIZED"
  | "VALIDATION"
  | "INACTIVE_ACCOUNT"
  | "RATE_LIMIT"
  | "TOKEN_INVALID"
  | "EMAIL_NOT_VERIFIED"
  | "TERMS_NOT_ACCEPTED"
  | "PARENTAL_CONSENT_REQUIRED"
  | "TOO_MANY_ATTEMPTS";

export class AuthError extends Error {
  code: AuthErrorCode;

  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.name = "AuthError";
    this.code = code;
  }
}

export function isStaffRole(role: UserRole | string | undefined): boolean {
  return (
    role === "teacher" || role === "school_admin" || role === "platform_admin"
  );
}
