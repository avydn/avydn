/* eslint-disable @typescript-eslint/require-await */
import { randomUUID } from 'crypto';
import type {
  LinkedChildRecord,
  PendingParentLinkRecord,
  PersistBasicProfileInput,
  PersistParentProfileInput,
  PersistStudentProfileInput,
  ProfileRepository,
  ProfileUserRecord,
  StudentSnapshotRecord,
} from '../infrastructure/persistence/profile.repository';

type StoredLink = LinkedChildRecord & { parentId: string };

/** In-memory ProfileRepository for unit tests. */
export class InMemoryProfileRepository implements ProfileRepository {
  private users = new Map<string, ProfileUserRecord>();
  private inviteIndex = new Map<string, string>();
  private links: StoredLink[] = [];
  private readonly studyTargets = new Map<string, number>();

  seed(user: ProfileUserRecord): void {
    this.users.set(user.id, structuredClone(user));
    if (user.student?.inviteCode) {
      this.inviteIndex.set(user.student.inviteCode, user.id);
    }
  }

  async findByUserId(userId: string): Promise<ProfileUserRecord | null> {
    const user = this.users.get(userId);
    return user ? structuredClone(user) : null;
  }

  async findUserIdByPhone(phone: string): Promise<string | null> {
    for (const user of this.users.values()) {
      if (user.phone === phone) return user.id;
    }
    return null;
  }

  async findStudentIdByInviteCode(inviteCode: string): Promise<string | null> {
    return this.inviteIndex.get(inviteCode) ?? null;
  }

  async listChildren(parentId: string): Promise<LinkedChildRecord[]> {
    return this.links
      .filter((link) => link.parentId === parentId)
      .map((link) => {
        const { parentId: unusedParentId, ...child } = link;
        void unusedParentId;
        return structuredClone(child);
      });
  }

  async findLinkedChild(
    parentId: string,
    studentId: string,
  ): Promise<LinkedChildRecord | null> {
    const link = this.links.find(
      (item) => item.parentId === parentId && item.studentId === studentId,
    );
    if (!link) return null;
    const { parentId: unusedParentId, ...child } = link;
    void unusedParentId;
    return structuredClone(child);
  }

  async listPendingParentLinks(
    studentId: string,
  ): Promise<PendingParentLinkRecord[]> {
    return this.links
      .filter((link) => link.studentId === studentId && !link.verifiedAt)
      .map((link) => {
        const parent = this.users.get(link.parentId);
        return {
          linkId: link.linkId,
          parentId: link.parentId,
          parentFullName: parent?.fullName ?? null,
          parentEmail: parent?.email ?? null,
          linkedAt: structuredClone(link.linkedAt),
        };
      });
  }

  async approveParentLink(
    linkId: string,
    studentId: string,
  ): Promise<LinkedChildRecord | null> {
    const link = this.links.find(
      (item) => item.linkId === linkId && item.studentId === studentId,
    );
    if (!link) return null;
    if (!link.verifiedAt) link.verifiedAt = new Date();
    const { parentId: unusedParentId, ...child } = link;
    void unusedParentId;
    return structuredClone(child);
  }

  async findStudentSnapshot(
    studentId: string,
  ): Promise<StudentSnapshotRecord | null> {
    const user = this.users.get(studentId);
    if (!user?.student) return null;
    return {
      id: user.id,
      fullName: user.fullName,
      grade: user.student.grade,
      track: user.student.track,
      subjects: [...user.student.subjects],
      inviteCode: user.student.inviteCode,
    };
  }

  async findStudentSnapshots(
    studentIds: string[],
  ): Promise<StudentSnapshotRecord[]> {
    const snapshots: StudentSnapshotRecord[] = [];
    for (const studentId of new Set(studentIds)) {
      const snapshot = await this.findStudentSnapshot(studentId);
      if (snapshot) snapshots.push(snapshot);
    }
    return snapshots;
  }

  async listCohortStudentIds(
    grade: number,
    track: string | null,
    excludeStudentId: string,
  ): Promise<string[]> {
    const ids: string[] = [];
    for (const user of this.users.values()) {
      if (user.id === excludeStudentId || !user.student) continue;
      if (user.student.profileCompletedAt == null) continue;
      if (user.student.grade !== grade) continue;
      if (track && user.student.track !== track) continue;
      ids.push(user.id);
    }
    return ids;
  }

  async ensureRoleShell(userId: string, role: string): Promise<void> {
    const user = this.users.get(userId);
    if (!user) return;
    if (role === 'student' && !user.student) {
      user.student = {
        grade: null,
        track: null,
        subjects: [],
        inviteCode: null,
        schoolName: null,
        birthYear: null,
        profileCompletedAt: null,
      };
    }
    if (role === 'parent' && !user.parent) {
      user.parent = { childrenCount: 0 };
    }
  }

  async saveStudentProfile(
    input: PersistStudentProfileInput,
  ): Promise<ProfileUserRecord> {
    const user = this.users.get(input.userId);
    if (!user) throw new Error('missing user');

    if (user.student?.inviteCode) {
      this.inviteIndex.delete(user.student.inviteCode);
    }

    this.applyUserBasics(user, input);
    user.status = 'active';
    user.student = {
      grade: input.grade,
      track: input.track,
      subjects: input.subjects,
      inviteCode: input.inviteCode,
      schoolName: input.schoolName,
      birthYear: input.birthYear,
      profileCompletedAt: input.markCompleted
        ? new Date()
        : (user.student?.profileCompletedAt ?? null),
    };
    this.inviteIndex.set(input.inviteCode, input.userId);
    return structuredClone(user);
  }

  async saveParentProfile(
    input: PersistParentProfileInput,
  ): Promise<ProfileUserRecord> {
    const user = this.users.get(input.userId);
    const child = this.users.get(input.childStudentId);
    if (!user || !child?.student) throw new Error('missing user/child');

    this.applyUserBasics(user, input);
    user.status = 'active';
    if (!user.parent) user.parent = { childrenCount: 0 };

    const existing = this.links.find(
      (link) =>
        link.parentId === input.userId &&
        link.studentId === input.childStudentId,
    );

    if (!existing) {
      this.links.push({
        linkId: randomUUID(),
        parentId: input.userId,
        studentId: input.childStudentId,
        fullName: child.fullName,
        email: child.email,
        grade: child.student.grade,
        track: child.student.track,
        subjects: [...child.student.subjects],
        inviteCode: child.student.inviteCode,
        relation: 'parent',
        // #23: pending until the student approves the link.
        verifiedAt: null,
        linkedAt: new Date(),
      });
      user.parent.childrenCount += 1;
    }

    return structuredClone(user);
  }

  async saveBasicProfile(
    input: PersistBasicProfileInput,
  ): Promise<ProfileUserRecord> {
    const user = this.users.get(input.userId);
    if (!user) throw new Error('missing user');
    this.applyUserBasics(user, input);
    return structuredClone(user);
  }

  async inviteCodeExists(
    inviteCode: string,
    excludeUserId?: string,
  ): Promise<boolean> {
    const owner = this.inviteIndex.get(inviteCode);
    if (!owner) return false;
    if (excludeUserId && owner === excludeUserId) return false;
    return true;
  }

  findStudyTarget(studentId: string): Promise<number | null> {
    return Promise.resolve(this.studyTargets.get(studentId) ?? null);
  }

  saveStudyTarget(studentId: string, minutes: number): Promise<number> {
    this.studyTargets.set(studentId, minutes);
    return Promise.resolve(minutes);
  }

  private applyUserBasics(
    user: ProfileUserRecord,
    input: {
      fullName: string;
      phone: string | null;
      locale?: string;
      notifications?: { email?: boolean; sms?: boolean; push?: boolean };
    },
  ): void {
    user.fullName = input.fullName;
    user.phone = input.phone;
    if (input.locale) user.locale = input.locale;
    if (input.notifications?.email != null) {
      user.notifyEmail = input.notifications.email;
    }
    if (input.notifications?.sms != null) {
      user.notifySms = input.notifications.sms;
    }
    if (input.notifications?.push != null) {
      user.notifyPush = input.notifications.push;
    }
    user.updatedAt = new Date();
  }
}

export function makeStudentUser(
  overrides: Partial<ProfileUserRecord> = {},
): ProfileUserRecord {
  const now = new Date('2026-08-01T10:00:00.000Z');
  return {
    id: '11111111-1111-1111-1111-111111111111',
    email: 'student@novis.app',
    phone: null,
    fullName: 'آوا',
    role: 'student',
    locale: 'fa',
    status: 'pending',
    notifyEmail: true,
    notifySms: true,
    notifyPush: true,
    emailVerifiedAt: new Date('2026-08-01T10:00:00.000Z'),
    createdAt: now,
    updatedAt: now,
    student: {
      grade: null,
      track: null,
      subjects: [],
      inviteCode: null,
      schoolName: null,
      birthYear: null,
      profileCompletedAt: null,
    },
    parent: null,
    ...overrides,
  };
}

export function makeParentUser(
  overrides: Partial<ProfileUserRecord> = {},
): ProfileUserRecord {
  const now = new Date('2026-08-01T10:00:00.000Z');
  return {
    id: '22222222-2222-2222-2222-222222222222',
    email: 'parent@novis.app',
    phone: null,
    fullName: 'سارا',
    role: 'parent',
    locale: 'fa',
    status: 'pending',
    notifyEmail: true,
    notifySms: true,
    notifyPush: true,
    emailVerifiedAt: new Date('2026-08-01T10:00:00.000Z'),
    createdAt: now,
    updatedAt: now,
    student: null,
    parent: { childrenCount: 0 },
    ...overrides,
  };
}
