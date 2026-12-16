import {
  INVITE_ATTEMPT_LIMIT,
  INVITE_ATTEMPT_WINDOW_MS,
  type InviteAttemptStore,
} from './invite-attempt-store';

type Entry = {
  failures: number;
  windowExpiresAt: number;
  lockedUntil: number | null;
};

/** In-memory InviteAttemptStore for tests (single process, fake clock). */
export class InMemoryInviteAttemptStore implements InviteAttemptStore {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  isLocked(parentId: string): Promise<boolean> {
    return Promise.resolve(this.liveEntry(parentId)?.lockedUntil != null);
  }

  recordFailure(parentId: string): Promise<void> {
    const now = this.now();
    let entry = this.liveEntry(parentId);
    if (!entry) {
      entry = {
        failures: 0,
        windowExpiresAt: now + INVITE_ATTEMPT_WINDOW_MS,
        lockedUntil: null,
      };
      this.entries.set(parentId, entry);
    }
    entry.failures += 1;
    if (entry.failures >= INVITE_ATTEMPT_LIMIT) {
      entry.lockedUntil = now + INVITE_ATTEMPT_WINDOW_MS;
      entry.failures = 0;
    }
    return Promise.resolve();
  }

  reset(parentId: string): Promise<void> {
    this.entries.delete(parentId);
    return Promise.resolve();
  }

  /** Returns the entry if its window/lock has not expired; drops it otherwise. */
  private liveEntry(parentId: string): Entry | null {
    const entry = this.entries.get(parentId);
    if (!entry) return null;
    const now = this.now();
    const expired =
      entry.lockedUntil != null
        ? now >= entry.lockedUntil
        : now >= entry.windowExpiresAt;
    if (expired) {
      this.entries.delete(parentId);
      return null;
    }
    return entry;
  }
}
