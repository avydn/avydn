import type {
  AcademicTrack,
  ChildSummary,
  NotificationPreferences,
  PendingParentLink,
  UserProfileView,
} from '../../domain/profile.types';

export const PROFILE_REPOSITORY = Symbol('PROFILE_REPOSITORY');

export type ProfileUserRecord = {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string | null;
  role: string;
  locale: string;
  status: string;
  notifyEmail: boolean;
  notifySms: boolean;
  notifyPush: boolean;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  student: {
    grade: number | null;
    track: string | null;
    subjects: string[];
    inviteCode: string | null;
    schoolName: string | null;
    birthYear: number | null;
    profileCompletedAt: Date | null;
  } | null;
  parent: {
    childrenCount: number;
  } | null;
};

export type LinkedChildRecord = {
  linkId: string;
  studentId: string;
  fullName: string | null;
  email: string | null;
  grade: number | null;
  track: string | null;
  subjects: string[];
  inviteCode: string | null;
  relation: string;
  verifiedAt: Date | null;
  linkedAt: Date;
};

export type PendingParentLinkRecord = {
  linkId: string;
  parentId: string;
  parentFullName: string | null;
  parentEmail: string | null;
  linkedAt: Date;
};

export type PersistStudentProfileInput = {
  userId: string;
  fullName: string;
  phone: string | null;
  locale?: string;
  notifications?: Partial<NotificationPreferences>;
  grade: number;
  track: string | null;
  subjects: string[];
  schoolName: string | null;
  birthYear: number | null;
  inviteCode: string;
  markCompleted: boolean;
};

export type PersistParentProfileInput = {
  userId: string;
  fullName: string;
  phone: string | null;
  locale?: string;
  notifications?: Partial<NotificationPreferences>;
  childStudentId: string;
};

export type PersistBasicProfileInput = {
  userId: string;
  fullName: string;
  phone: string | null;
  locale?: string;
  notifications?: Partial<NotificationPreferences>;
};

export type StudentSnapshotRecord = {
  id: string;
  fullName: string | null;
  grade: number | null;
  track: string | null;
  subjects: string[];
  inviteCode: string | null;
};

export interface ProfileRepository {
  findByUserId(userId: string): Promise<ProfileUserRecord | null>;
  findUserIdByPhone(phone: string): Promise<string | null>;
  findStudentIdByInviteCode(inviteCode: string): Promise<string | null>;
  listChildren(parentId: string): Promise<LinkedChildRecord[]>;
  findLinkedChild(
    parentId: string,
    studentId: string,
  ): Promise<LinkedChildRecord | null>;
  findStudentSnapshot(studentId: string): Promise<StudentSnapshotRecord | null>;
  /**
   * Batch form of `findStudentSnapshot` (#28): one query for many students.
   * Ids with no student row are simply omitted.
   */
  findStudentSnapshots(studentIds: string[]): Promise<StudentSnapshotRecord[]>;
  listPendingParentLinks(studentId: string): Promise<PendingParentLinkRecord[]>;
  /**
   * Approving sets verifiedAt (#23). Returns null when no link with this id
   * belongs to the student (approval of another student's link is NOT_FOUND).
   */
  approveParentLink(
    linkId: string,
    studentId: string,
  ): Promise<LinkedChildRecord | null>;
  listCohortStudentIds(
    grade: number,
    track: string | null,
    excludeStudentId: string,
  ): Promise<string[]>;
  ensureRoleShell(userId: string, role: string): Promise<void>;
  saveStudentProfile(
    input: PersistStudentProfileInput,
  ): Promise<ProfileUserRecord>;
  saveParentProfile(
    input: PersistParentProfileInput,
  ): Promise<ProfileUserRecord>;
  saveBasicProfile(input: PersistBasicProfileInput): Promise<ProfileUserRecord>;
  inviteCodeExists(
    inviteCode: string,
    excludeUserId?: string,
  ): Promise<boolean>;
  findStudyTarget(studentId: string): Promise<number | null>;
  saveStudyTarget(studentId: string, minutes: number): Promise<number>;
}

export function toProfileView(record: ProfileUserRecord): UserProfileView {
  return {
    id: record.id,
    email: record.email,
    phone: record.phone,
    fullName: record.fullName,
    role: record.role,
    locale: record.locale,
    status: record.status,
    emailVerifiedAt: record.emailVerifiedAt,
    notifications: {
      email: record.notifyEmail,
      sms: record.notifySms,
      push: record.notifyPush,
    },
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    student: record.student
      ? {
          grade: record.student.grade,
          track: (record.student.track as AcademicTrack | null) ?? null,
          subjects: record.student.subjects,
          inviteCode: record.student.inviteCode,
          schoolName: record.student.schoolName,
          birthYear: record.student.birthYear,
          completed: record.student.profileCompletedAt != null,
        }
      : null,
    parent: record.parent
      ? {
          completed: record.parent.childrenCount > 0,
          linkedChildrenCount: record.parent.childrenCount,
        }
      : null,
  };
}

export function toChildSummary(record: LinkedChildRecord): ChildSummary {
  // #23 (review fix): a pending link must not disclose the child's email or
  // invite code to the linking parent before the student approves — only
  // the minimal identity fields below. Single mapping point, so both the
  // Prisma and in-memory repositories are scoped identically. Verified
  // links keep the full summary.
  const pending = record.verifiedAt == null;
  return {
    linkId: record.linkId,
    id: record.studentId,
    fullName: record.fullName,
    email: pending ? null : record.email,
    grade: record.grade,
    track: (record.track as AcademicTrack | null) ?? null,
    subjects: record.subjects,
    inviteCode: pending ? null : record.inviteCode,
    relation: record.relation,
    verifiedAt: record.verifiedAt,
    linkedAt: record.linkedAt,
  };
}

export function toPendingParentLink(
  record: PendingParentLinkRecord,
): PendingParentLink {
  return { ...record };
}
