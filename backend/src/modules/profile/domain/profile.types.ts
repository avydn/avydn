export const ACADEMIC_TRACKS = [
  'math-physics',
  'experimental',
  'humanities',
  'islamic',
] as const;

export type AcademicTrack = (typeof ACADEMIC_TRACKS)[number];

export const MIN_GRADE = 1;
export const MAX_GRADE = 12;
export const UPPER_SECONDARY_MIN_GRADE = 10;

export type NotificationPreferences = {
  email: boolean;
  sms: boolean;
  push: boolean;
};

export type StudentProfileData = {
  grade: number | null;
  track: AcademicTrack | null;
  subjects: string[];
  inviteCode: string | null;
  schoolName: string | null;
  birthYear: number | null;
  completed: boolean;
};

export type ParentProfileData = {
  completed: boolean;
  linkedChildrenCount: number;
};

export type UserProfileView = {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string | null;
  role: string;
  locale: string;
  status: string;
  emailVerifiedAt: Date | null;
  notifications: NotificationPreferences;
  createdAt: Date;
  updatedAt: Date;
  student: StudentProfileData | null;
  parent: ParentProfileData | null;
};

export type ChildSummary = {
  /** ParentStudentLink id; the student approves the link with it (#23). */
  linkId: string;
  id: string;
  fullName: string | null;
  email: string | null;
  grade: number | null;
  track: AcademicTrack | null;
  subjects: string[];
  inviteCode: string | null;
  relation: string;
  verifiedAt: Date | null;
  linkedAt: Date;
};

/** A parent link still waiting for the student's approval (#23). */
export type PendingParentLink = {
  linkId: string;
  parentId: string;
  parentFullName: string | null;
  parentEmail: string | null;
  linkedAt: Date;
};

export type UpdateProfileCommand = {
  fullName?: string;
  phone?: string | null;
  locale?: string;
  notifications?: Partial<NotificationPreferences>;
  /** Student fields */
  grade?: number;
  track?: AcademicTrack | null;
  subjects?: string[];
  schoolName?: string | null;
  birthYear?: number | null;
  /** Parent: invite code to link a child */
  childInviteCode?: string;
};
