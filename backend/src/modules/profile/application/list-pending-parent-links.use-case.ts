import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileDomainError } from '../domain/profile.errors';
import type { PendingParentLink } from '../domain/profile.types';
import {
  PROFILE_REPOSITORY,
  toPendingParentLink,
  type ProfileRepository,
} from '../infrastructure/persistence/profile.repository';

/** Parent links awaiting this student's approval (#23). */
@Injectable()
export class ListPendingParentLinksUseCase {
  constructor(
    @Inject(PROFILE_REPOSITORY)
    private readonly profiles: ProfileRepository,
  ) {}

  async execute(authUser: AuthUser): Promise<PendingParentLink[]> {
    if (authUser.role !== 'student') {
      throw new ProfileDomainError(
        'FORBIDDEN',
        'Only students can list pending parent links',
      );
    }

    const links = await this.profiles.listPendingParentLinks(authUser.id);
    return links.map(toPendingParentLink);
  }
}
