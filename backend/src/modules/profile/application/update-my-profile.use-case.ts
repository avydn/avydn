import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { createInviteCode } from '../domain/invite-code';
import { ProfileDomainError } from '../domain/profile.errors';
import {
  assertBirthYear,
  assertParentChildInviteCode,
  assertStudentCompletion,
  assertValidFullName,
  assertValidPhone,
  normalizePhone,
} from '../domain/profile.policies';
import type {
  UpdateProfileCommand,
  UserProfileView,
} from '../domain/profile.types';
import {
  PROFILE_REPOSITORY,
  toProfileView,
  type ProfileRepository,
} from '../infrastructure/persistence/profile.repository';

@Injectable()
export class UpdateMyProfileUseCase {
  constructor(
    @Inject(PROFILE_REPOSITORY)
    private readonly profiles: ProfileRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    command: UpdateProfileCommand,
  ): Promise<UserProfileView> {
    const existing = await this.profiles.findByUserId(authUser.id);
    if (!existing) {
      throw new ProfileDomainError('NOT_FOUND', 'User profile not found');
    }

    const fullName = (command.fullName ?? existing.fullName ?? '').trim();
    assertValidFullName(fullName);

    const phone =
      command.phone !== undefined
        ? normalizePhone(command.phone)
        : existing.phone;
    assertValidPhone(phone);
    await this.assertPhoneAvailable(phone, authUser.id);

    await this.profiles.ensureRoleShell(authUser.id, authUser.role);

    if (authUser.role === 'student') {
      return this.updateStudent(
        authUser.id,
        existing,
        command,
        fullName,
        phone,
      );
    }

    if (authUser.role === 'parent') {
      return this.updateParent(authUser.id, existing, command, fullName, phone);
    }

    const record = await this.profiles.saveBasicProfile({
      userId: authUser.id,
      fullName,
      phone,
      locale: command.locale,
      notifications: command.notifications,
    });
    return toProfileView(record);
  }

  private async updateStudent(
    userId: string,
    existing: NonNullable<
      Awaited<ReturnType<ProfileRepository['findByUserId']>>
    >,
    command: UpdateProfileCommand,
    fullName: string,
    phone: string | null,
  ): Promise<UserProfileView> {
    const merged = {
      grade: command.grade ?? existing.student?.grade ?? undefined,
      track:
        command.track !== undefined
          ? command.track
          : ((existing.student?.track as UpdateProfileCommand['track']) ??
            undefined),
      subjects: command.subjects ?? existing.student?.subjects ?? [],
    };

    const { grade, track, subjects } = assertStudentCompletion(merged);
    assertBirthYear(
      command.birthYear !== undefined
        ? command.birthYear
        : existing.student?.birthYear,
    );

    let inviteCode = existing.student?.inviteCode ?? null;
    if (!inviteCode) {
      inviteCode = await this.allocateInviteCode(userId);
    }

    const record = await this.profiles.saveStudentProfile({
      userId,
      fullName,
      phone,
      locale: command.locale,
      notifications: command.notifications,
      grade,
      track,
      subjects,
      schoolName:
        command.schoolName !== undefined
          ? command.schoolName
          : (existing.student?.schoolName ?? null),
      birthYear:
        command.birthYear !== undefined
          ? command.birthYear
          : (existing.student?.birthYear ?? null),
      inviteCode,
      markCompleted: existing.student?.profileCompletedAt == null,
    });

    return toProfileView(record);
  }

  private async updateParent(
    userId: string,
    existing: NonNullable<
      Awaited<ReturnType<ProfileRepository['findByUserId']>>
    >,
    command: UpdateProfileCommand,
    fullName: string,
    phone: string | null,
  ): Promise<UserProfileView> {
    const hasLinkedChild = (existing.parent?.childrenCount ?? 0) > 0;

    if (!command.childInviteCode?.trim()) {
      if (!hasLinkedChild) {
        assertParentChildInviteCode(command.childInviteCode);
      }

      const record = await this.profiles.saveBasicProfile({
        userId,
        fullName,
        phone,
        locale: command.locale,
        notifications: command.notifications,
      });
      return toProfileView(record);
    }

    const inviteCode = assertParentChildInviteCode(command.childInviteCode);
    const childStudentId =
      await this.profiles.findStudentIdByInviteCode(inviteCode);

    if (!childStudentId) {
      throw new ProfileDomainError(
        'INVITE_NOT_FOUND',
        'No student found for this invite code',
      );
    }

    if (childStudentId === userId) {
      throw new ProfileDomainError(
        'VALIDATION',
        'Cannot link your own account as a child',
      );
    }

    const record = await this.profiles.saveParentProfile({
      userId,
      fullName,
      phone,
      locale: command.locale,
      notifications: command.notifications,
      childStudentId,
    });

    return toProfileView(record);
  }

  private async allocateInviteCode(userId: string): Promise<string> {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = createInviteCode();
      const taken = await this.profiles.inviteCodeExists(code, userId);
      if (!taken) return code;
    }
    throw new ProfileDomainError(
      'CONFLICT',
      'Could not allocate a unique invite code',
    );
  }

  private async assertPhoneAvailable(
    phone: string | null,
    userId: string,
  ): Promise<void> {
    if (!phone) return;
    const ownerId = await this.profiles.findUserIdByPhone(phone);
    if (ownerId && ownerId !== userId) {
      throw new ProfileDomainError(
        'CONFLICT',
        'Phone number is already in use',
      );
    }
  }
}
