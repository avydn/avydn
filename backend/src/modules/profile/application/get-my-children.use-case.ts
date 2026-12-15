import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileDomainError } from '../domain/profile.errors';
import type { ChildSummary } from '../domain/profile.types';
import {
  PROFILE_REPOSITORY,
  toChildSummary,
  type ProfileRepository,
} from '../infrastructure/persistence/profile.repository';

@Injectable()
export class GetMyChildrenUseCase {
  constructor(
    @Inject(PROFILE_REPOSITORY)
    private readonly profiles: ProfileRepository,
  ) {}

  async execute(authUser: AuthUser): Promise<ChildSummary[]> {
    if (authUser.role !== 'parent') {
      throw new ProfileDomainError(
        'FORBIDDEN',
        'Only parents can list linked children',
      );
    }

    await this.profiles.ensureRoleShell(authUser.id, authUser.role);
    const children = await this.profiles.listChildren(authUser.id);
    return children.map(toChildSummary);
  }
}
