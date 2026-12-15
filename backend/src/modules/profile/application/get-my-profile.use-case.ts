import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileDomainError } from '../domain/profile.errors';
import type { UserProfileView } from '../domain/profile.types';
import {
  PROFILE_REPOSITORY,
  toProfileView,
  type ProfileRepository,
} from '../infrastructure/persistence/profile.repository';

@Injectable()
export class GetMyProfileUseCase {
  constructor(
    @Inject(PROFILE_REPOSITORY)
    private readonly profiles: ProfileRepository,
  ) {}

  async execute(authUser: AuthUser): Promise<UserProfileView> {
    await this.profiles.ensureRoleShell(authUser.id, authUser.role);
    const record = await this.profiles.findByUserId(authUser.id);
    if (!record) {
      throw new ProfileDomainError('NOT_FOUND', 'User profile not found');
    }
    return toProfileView(record);
  }
}
