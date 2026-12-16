import type {
  AcademicTrack,
  Grade,
  SubjectId,
  User,
  UserRole,
} from "@/lib/auth/types";

/** Backend `/me` and auth `user` payload. */
export type ApiProfile = {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string | null;
  role: string;
  locale: string;
  status: string;
  emailVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  student: {
    grade: number | null;
    track: string | null;
    subjects: string[];
    inviteCode: string | null;
    schoolName: string | null;
    birthYear: number | null;
    completed: boolean;
  } | null;
  parent: {
    completed: boolean;
    linkedChildrenCount: number;
  } | null;
};

export type ApiChildSummary = {
  linkId: string;
  id: string;
  fullName: string | null;
  email: string | null;
  grade: number | null;
  track: string | null;
  subjects: string[];
  inviteCode: string | null;
  relation: string;
  verifiedAt: string | null;
  linkedAt: string;
};

/** Backend `/me/parent-requests` entry: a link awaiting student approval (#23). */
export type ApiPendingParentLink = {
  linkId: string;
  parentId: string;
  parentFullName: string | null;
  parentEmail: string | null;
  linkedAt: string;
};

export type AuthTokensResponse = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user: ApiProfile;
};

export function mapApiProfileToUser(profile: ApiProfile): User {
  const role = normalizeRole(profile.role);
  const completed =
    role === "student"
      ? Boolean(profile.student?.completed)
      : role === "parent"
        ? Boolean(profile.parent?.completed)
        : Boolean(profile.fullName);

  return {
    id: profile.id,
    email: profile.email ?? "",
    role,
    emailVerified: Boolean(profile.emailVerifiedAt),
    createdAt: profile.createdAt,
    profile: {
      fullName: profile.fullName ?? "",
      phone: profile.phone ?? undefined,
      grade: (profile.student?.grade ?? undefined) as Grade | undefined,
      track: (profile.student?.track ?? undefined) as AcademicTrack | undefined,
      subjects: (profile.student?.subjects ?? []) as SubjectId[],
      inviteCode: profile.student?.inviteCode ?? undefined,
      completed,
    },
  };
}

function normalizeRole(role: string): UserRole {
  if (role === "parent") return "parent";
  if (role === "teacher") return "teacher";
  if (role === "school_admin") return "school_admin";
  if (role === "platform_admin") return "platform_admin";
  return "student";
}

export function mapChildToUser(child: ApiChildSummary): User {
  return {
    id: child.id,
    email: child.email ?? "",
    role: "student",
    emailVerified: true,
    createdAt: child.linkedAt,
    profile: {
      fullName: child.fullName ?? "",
      grade: (child.grade ?? undefined) as Grade | undefined,
      track: (child.track ?? undefined) as AcademicTrack | undefined,
      subjects: (child.subjects ?? []) as SubjectId[],
      inviteCode: child.inviteCode ?? undefined,
      // #23: pending links (verifiedAt=null) grant no child-data access yet.
      linkVerified: Boolean(child.verifiedAt),
      completed: true,
    },
  };
}
