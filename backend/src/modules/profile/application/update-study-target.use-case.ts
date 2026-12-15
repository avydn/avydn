import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileDomainError } from '../domain/profile.errors';
import {
  PROFILE_REPOSITORY,
  type ProfileRepository,
} from '../infrastructure/persistence/profile.repository';

export const STUDY_TARGET_MIN = 60;
export const STUDY_TARGET_MAX = 10_080;

@Injectable()
export class UpdateStudyTargetUseCase {
  constructor(
    @Inject(PROFILE_REPOSITORY)
    private readonly profiles: ProfileRepository,
  ) {}

  async execute(authUser: AuthUser, minutes: number): Promise<number> {
    if (authUser.role !== 'student') {
      throw new ProfileDomainError(
        'FORBIDDEN',
        'فقط دانش‌آموز می‌تواند هدف مطالعه را تنظیم کند.',
      );
    }
    const value = Math.trunc(Number(minutes));
    if (
      !Number.isFinite(value) ||
      value < STUDY_TARGET_MIN ||
      value > STUDY_TARGET_MAX
    ) {
      throw new ProfileDomainError(
        'VALIDATION',
        `هدف مطالعه باید بین ${STUDY_TARGET_MIN} تا ${STUDY_TARGET_MAX} دقیقه در هفته باشد.`,
      );
    }
    return this.profiles.saveStudyTarget(authUser.id, value);
  }
}
