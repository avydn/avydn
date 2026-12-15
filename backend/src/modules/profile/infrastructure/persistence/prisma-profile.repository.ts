import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { ProfileDomainError } from '../../domain/profile.errors';
import type { NotificationPreferences } from '../../domain/profile.types';
import { withProfileUniqueConflict } from './map-prisma-unique-error';
import type {
  LinkedChildRecord,
  PersistBasicProfileInput,
  PersistParentProfileInput,
  PersistStudentProfileInput,
  ProfileRepository,
  ProfileUserRecord,
  StudentSnapshotRecord,
} from './profile.repository';

type UserWithRelations = {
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
    _count: { children: number };
  } | null;
};

type UserBasicsInput = {
  fullName: string;
  phone: string | null;
  locale?: string;
  notifications?: Partial<NotificationPreferences>;
  status?: 'active';
};

@Injectable()
export class PrismaProfileRepository implements ProfileRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByUserId(userId: string): Promise<ProfileUserRecord | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        student: true,
        parent: { include: { _count: { select: { children: true } } } },
      },
    });
    return user ? this.mapUser(user) : null;
  }

  async findUserIdByPhone(phone: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { phone },
      select: { id: true },
    });
    return user?.id ?? null;
  }

  async findStudentIdByInviteCode(inviteCode: string): Promise<string | null> {
    const student = await this.prisma.student.findUnique({
      where: { inviteCode },
      select: { userId: true },
    });
    return student?.userId ?? null;
  }

  async listChildren(parentId: string): Promise<LinkedChildRecord[]> {
    const links = await this.prisma.parentStudentLink.findMany({
      where: { parentId },
      include: {
        student: {
          include: {
            user: { select: { fullName: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return links.map((link) => ({
      studentId: link.studentId,
      fullName: link.student.user.fullName,
      email: link.student.user.email,
      grade: link.student.grade,
      track: link.student.track,
      subjects: link.student.subjects,
      inviteCode: link.student.inviteCode,
      relation: link.relation,
      verifiedAt: link.verifiedAt,
      linkedAt: link.createdAt,
    }));
  }

  async findLinkedChild(
    parentId: string,
    studentId: string,
  ): Promise<LinkedChildRecord | null> {
    const link = await this.prisma.parentStudentLink.findUnique({
      where: { parentId_studentId: { parentId, studentId } },
      include: {
        student: {
          include: {
            user: { select: { fullName: true, email: true } },
          },
        },
      },
    });
    if (!link) return null;
    return {
      studentId: link.studentId,
      fullName: link.student.user.fullName,
      email: link.student.user.email,
      grade: link.student.grade,
      track: link.student.track,
      subjects: link.student.subjects,
      inviteCode: link.student.inviteCode,
      relation: link.relation,
      verifiedAt: link.verifiedAt,
      linkedAt: link.createdAt,
    };
  }

  async findStudentSnapshot(
    studentId: string,
  ): Promise<StudentSnapshotRecord | null> {
    const student = await this.prisma.student.findUnique({
      where: { userId: studentId },
      include: { user: { select: { fullName: true } } },
    });
    if (!student) return null;
    return {
      id: student.userId,
      fullName: student.user.fullName,
      grade: student.grade,
      track: student.track,
      subjects: student.subjects,
      inviteCode: student.inviteCode,
    };
  }

  async listCohortStudentIds(
    grade: number,
    track: string | null,
    excludeStudentId: string,
  ): Promise<string[]> {
    const rows = await this.prisma.student.findMany({
      where: {
        grade,
        ...(track ? { track } : {}),
        userId: { not: excludeStudentId },
        profileCompletedAt: { not: null },
      },
      select: { userId: true },
    });
    return rows.map((row) => row.userId);
  }

  async ensureRoleShell(userId: string, role: string): Promise<void> {
    if (role === 'student') {
      await this.prisma.student.upsert({
        where: { userId },
        create: { userId },
        update: {},
      });
      return;
    }
    if (role === 'parent') {
      await this.prisma.parent.upsert({
        where: { userId },
        create: { userId },
        update: {},
      });
    }
  }

  async saveStudentProfile(
    input: PersistStudentProfileInput,
  ): Promise<ProfileUserRecord> {
    await withProfileUniqueConflict(async () => {
      await this.prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: input.userId },
          data: this.userUpdateData({
            fullName: input.fullName,
            phone: input.phone,
            locale: input.locale,
            notifications: input.notifications,
            status: 'active',
          }),
        });

        await tx.student.upsert({
          where: { userId: input.userId },
          create: {
            userId: input.userId,
            grade: input.grade,
            track: input.track,
            subjects: input.subjects,
            schoolName: input.schoolName,
            birthYear: input.birthYear,
            inviteCode: input.inviteCode,
            profileCompletedAt: input.markCompleted ? new Date() : null,
          },
          update: {
            grade: input.grade,
            track: input.track,
            subjects: input.subjects,
            schoolName: input.schoolName,
            birthYear: input.birthYear,
            inviteCode: input.inviteCode,
            ...(input.markCompleted ? { profileCompletedAt: new Date() } : {}),
          },
        });
      });
    });

    const refreshed = await this.findByUserId(input.userId);
    if (!refreshed) {
      throw new Error(`User ${input.userId} missing after student save`);
    }
    return refreshed;
  }

  async saveParentProfile(
    input: PersistParentProfileInput,
  ): Promise<ProfileUserRecord> {
    await withProfileUniqueConflict(async () => {
      await this.prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: input.userId },
          data: this.userUpdateData({
            fullName: input.fullName,
            phone: input.phone,
            locale: input.locale,
            notifications: input.notifications,
            status: 'active',
          }),
        });

        await tx.parent.upsert({
          where: { userId: input.userId },
          create: { userId: input.userId },
          update: {},
        });

        await tx.parentStudentLink.upsert({
          where: {
            parentId_studentId: {
              parentId: input.userId,
              studentId: input.childStudentId,
            },
          },
          create: {
            parentId: input.userId,
            studentId: input.childStudentId,
            relation: 'parent',
            verifiedAt: new Date(),
          },
          update: {
            verifiedAt: new Date(),
          },
        });
      });
    });

    const refreshed = await this.findByUserId(input.userId);
    if (!refreshed) {
      throw new Error(`User ${input.userId} missing after parent save`);
    }
    return refreshed;
  }

  async saveBasicProfile(
    input: PersistBasicProfileInput,
  ): Promise<ProfileUserRecord> {
    await withProfileUniqueConflict(async () => {
      await this.prisma.user.update({
        where: { id: input.userId },
        data: this.userUpdateData({
          fullName: input.fullName,
          phone: input.phone,
          locale: input.locale,
          notifications: input.notifications,
        }),
      });
    });

    const refreshed = await this.findByUserId(input.userId);
    if (!refreshed) {
      throw new Error(`User ${input.userId} missing after basic save`);
    }
    return refreshed;
  }

  async inviteCodeExists(
    inviteCode: string,
    excludeUserId?: string,
  ): Promise<boolean> {
    const existing = await this.prisma.student.findUnique({
      where: { inviteCode },
      select: { userId: true },
    });
    if (!existing) return false;
    if (excludeUserId && existing.userId === excludeUserId) return false;
    return true;
  }

  async findStudyTarget(studentId: string): Promise<number | null> {
    const student = await this.prisma.student.findUnique({
      where: { userId: studentId },
      select: { weeklyStudyTargetMinutes: true },
    });
    return student?.weeklyStudyTargetMinutes ?? null;
  }

  async saveStudyTarget(studentId: string, minutes: number): Promise<number> {
    const result = await this.prisma.student.updateMany({
      where: { userId: studentId },
      data: { weeklyStudyTargetMinutes: minutes },
    });
    if (result.count === 0) {
      throw new ProfileDomainError('NOT_FOUND', 'دانش‌آموز پیدا نشد.');
    }
    return minutes;
  }

  private userUpdateData(input: UserBasicsInput) {
    return {
      fullName: input.fullName,
      phone: input.phone,
      ...(input.locale != null ? { locale: input.locale } : {}),
      ...(input.notifications?.email != null
        ? { notifyEmail: input.notifications.email }
        : {}),
      ...(input.notifications?.sms != null
        ? { notifySms: input.notifications.sms }
        : {}),
      ...(input.notifications?.push != null
        ? { notifyPush: input.notifications.push }
        : {}),
      ...(input.status ? { status: input.status } : {}),
    };
  }

  private mapUser(user: UserWithRelations): ProfileUserRecord {
    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      fullName: user.fullName,
      role: user.role,
      locale: user.locale,
      status: user.status,
      notifyEmail: user.notifyEmail,
      notifySms: user.notifySms,
      notifyPush: user.notifyPush,
      emailVerifiedAt: user.emailVerifiedAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      student: user.student
        ? {
            grade: user.student.grade,
            track: user.student.track,
            subjects: user.student.subjects,
            inviteCode: user.student.inviteCode,
            schoolName: user.student.schoolName,
            birthYear: user.student.birthYear,
            profileCompletedAt: user.student.profileCompletedAt,
          }
        : null,
      parent: user.parent
        ? { childrenCount: user.parent._count.children }
        : null,
    };
  }
}
