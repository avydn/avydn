import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import {
  toDashboardPrefs,
  type DashboardPrefs,
  type DashboardPrefsInput,
} from '../domain/dashboard-prefs';
import {
  DASHBOARD_PREFS_REPOSITORY,
  type DashboardPrefsRepository,
} from '../infrastructure/persistence/dashboard-prefs.repository';
import { assertStudent } from './role-access';

@Injectable()
export class UpdateDashboardPrefsUseCase {
  constructor(
    @Inject(DASHBOARD_PREFS_REPOSITORY)
    private readonly prefs: DashboardPrefsRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    input: DashboardPrefsInput,
  ): Promise<DashboardPrefs> {
    assertStudent(authUser);
    const normalized = toDashboardPrefs(input);
    await this.prefs.save(authUser.id, normalized);
    return normalized;
  }
}
