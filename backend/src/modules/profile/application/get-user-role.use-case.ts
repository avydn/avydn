import { Inject, Injectable } from '@nestjs/common';
import type { AuthUserRole } from '../../../common/auth';
import {
  PROFILE_REPOSITORY,
  type ProfileRepository,
} from '../infrastructure/persistence/profile.repository';

const AUTH_USER_ROLES: AuthUserRole[] = [
  'student',
  'parent',
  'teacher',
  'school_admin',
  'platform_admin',
];

@Injectable()
export class GetUserRoleUseCase {
  constructor(
    @Inject(PROFILE_REPOSITORY)
    private readonly profiles: ProfileRepository,
  ) {}

  async execute(userId: string): Promise<AuthUserRole | null> {
    const record = await this.profiles.findByUserId(userId);
    if (!record) {
      return null;
    }
    return (AUTH_USER_ROLES as string[]).includes(record.role)
      ? (record.role as AuthUserRole)
      : null;
  }
}
