import type { DashboardPrefs } from '../domain/dashboard-prefs';
import type { DashboardPrefsRepository } from '../infrastructure/persistence/dashboard-prefs.repository';

/** In-memory DashboardPrefsRepository for unit/HTTP tests. */
export class InMemoryDashboardPrefsRepository implements DashboardPrefsRepository {
  private readonly store = new Map<string, unknown>();

  seed(studentId: string, value: unknown): void {
    this.store.set(studentId, structuredClone(value));
  }

  findRaw(studentId: string): Promise<unknown> {
    return Promise.resolve(this.store.get(studentId) ?? null);
  }

  save(studentId: string, prefs: DashboardPrefs): Promise<void> {
    this.store.set(studentId, structuredClone(prefs));
    return Promise.resolve();
  }
}
