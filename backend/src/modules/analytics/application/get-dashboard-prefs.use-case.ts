import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import {
  normalizeDashboardPrefs,
  type DashboardPrefs,
} from '../domain/dashboard-prefs';
import {
  DASHBOARD_PREFS_REPOSITORY,
  type DashboardPrefsRepository,
} from '../infrastructure/persistence/dashboard-prefs.repository';
import { assertStudent } from './role-access';

@Injectable()
export class GetDashboardPrefsUseCase {
  constructor(
    @Inject(DASHBOARD_PREFS_REPOSITORY)
    private readonly prefs: DashboardPrefsRepository,
  ) {}

  async execute(authUser: AuthUser): Promise<DashboardPrefs> {
    assertStudent(authUser);
    return normalizeDashboardPrefs(await this.prefs.findRaw(authUser.id));
  }
}
