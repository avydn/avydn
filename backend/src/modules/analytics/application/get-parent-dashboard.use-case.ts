import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import type { ProgressDashboard } from '../domain/build-progress';
import {
  AssembleProgressUseCase,
  rethrowProfileError,
} from './assemble-progress.use-case';
import { assertParent } from './role-access';

@Injectable()
export class GetParentDashboardUseCase {
  constructor(
    private readonly assemble: AssembleProgressUseCase,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(
    authUser: AuthUser,
    studentId: string,
  ): Promise<ProgressDashboard> {
    assertParent(authUser);
    await this.profiles
      .requireLinkedChild(authUser, studentId)
      .catch(rethrowProfileError);
    return this.assemble.execute(studentId);
  }
}
