import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileDomainError } from '../domain/profile.errors';
import type { ChildSummary } from '../domain/profile.types';
import {
  PROFILE_REPOSITORY,
  toChildSummary,
  type ProfileRepository,
} from '../infrastructure/persistence/profile.repository';

/**
 * Student approves a pending parent link (#23). Only the linked student can
 * approve their own link; approving again is idempotent.
 */
@Injectable()
export class ApproveParentLinkUseCase {
  constructor(
    @Inject(PROFILE_REPOSITORY)
    private readonly profiles: ProfileRepository,
  ) {}

  async execute(authUser: AuthUser, linkId: string): Promise<ChildSummary> {
    if (authUser.role !== 'student') {
      throw new ProfileDomainError(
        'FORBIDDEN',
        'Only students can approve a parent link',
      );
    }

    const child = await this.profiles.approveParentLink(linkId, authUser.id);
    if (!child) {
      throw new ProfileDomainError(
        'NOT_FOUND',
        'Parent link request not found',
      );
    }
    return toChildSummary(child);
  }
}
