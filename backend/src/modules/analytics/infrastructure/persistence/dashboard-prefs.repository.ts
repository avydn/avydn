import type { DashboardPrefs } from '../../domain/dashboard-prefs';

export const DASHBOARD_PREFS_REPOSITORY = Symbol('DASHBOARD_PREFS_REPOSITORY');

export interface DashboardPrefsRepository {
  /** Raw persisted JSON (or null); normalization happens in the domain. */
  findRaw(studentId: string): Promise<unknown>;
  save(studentId: string, prefs: DashboardPrefs): Promise<void>;
}
