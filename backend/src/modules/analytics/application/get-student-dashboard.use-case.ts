import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import type { ProgressDashboard } from '../domain/build-progress';
import { AssembleProgressUseCase } from './assemble-progress.use-case';
import { assertStudent } from './role-access';

@Injectable()
export class GetStudentDashboardUseCase {
  constructor(private readonly assemble: AssembleProgressUseCase) {}

  async execute(authUser: AuthUser): Promise<ProgressDashboard> {
    assertStudent(authUser);
    return this.assemble.execute(authUser.id);
  }
}
