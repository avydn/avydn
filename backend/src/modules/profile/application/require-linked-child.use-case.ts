import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { AccessDeniedError } from '../../../common/auth/access';
import { ProfileDomainError } from '../domain/profile.errors';
import type { ChildSummary } from '../domain/profile.types';
import {
  PROFILE_REPOSITORY,
  toChildSummary,
  type ProfileRepository,
} from '../infrastructure/persistence/profile.repository';
import { assertParentOfVerifiedChild } from './role-access';

@Injectable()
export class RequireLinkedChildUseCase {
  constructor(
    @Inject(PROFILE_REPOSITORY)
    private readonly profiles: ProfileRepository,
  ) {}

  async execute(authUser: AuthUser, studentId: string): Promise<ChildSummary> {
    try {
      const child = await assertParentOfVerifiedChild(
        this.profiles,
        authUser,
        studentId,
      );
      return toChildSummary(child);
    } catch (error) {
      if (error instanceof AccessDeniedError) {
        throw new ProfileDomainError(
          error.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'FORBIDDEN',
          error.message,
        );
      }
      throw error;
    }
  }
}
