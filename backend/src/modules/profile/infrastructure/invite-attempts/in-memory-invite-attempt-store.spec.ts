import {
  INVITE_ATTEMPT_LIMIT,
  INVITE_ATTEMPT_WINDOW_MS,
} from './invite-attempt-store';
import { InMemoryInviteAttemptStore } from './in-memory-invite-attempt-store';

describe('InMemoryInviteAttemptStore', () => {
  let now: number;
  let store: InMemoryInviteAttemptStore;

  beforeEach(() => {
    now = 1_000_000;
    store = new InMemoryInviteAttemptStore(() => now);
  });

  it('locks after 5 failures in the window (#23)', async () => {
    for (let i = 0; i < INVITE_ATTEMPT_LIMIT - 1; i += 1) {
      await store.recordFailure('parent-1');
      await expect(store.isLocked('parent-1')).resolves.toBe(false);
    }
    await store.recordFailure('parent-1');
    await expect(store.isLocked('parent-1')).resolves.toBe(true);
  });

  it('unlocks once the lock window passes', async () => {
    for (let i = 0; i < INVITE_ATTEMPT_LIMIT; i += 1) {
      await store.recordFailure('parent-1');
    }
    now += INVITE_ATTEMPT_WINDOW_MS + 1;
    await expect(store.isLocked('parent-1')).resolves.toBe(false);
  });

  it('expires failures that did not reach the limit', async () => {
    for (let i = 0; i < INVITE_ATTEMPT_LIMIT - 1; i += 1) {
      await store.recordFailure('parent-1');
    }
    now += INVITE_ATTEMPT_WINDOW_MS + 1;
    for (let i = 0; i < INVITE_ATTEMPT_LIMIT - 1; i += 1) {
      await store.recordFailure('parent-1');
    }
    await expect(store.isLocked('parent-1')).resolves.toBe(false);
  });

  it('reset clears failures and any lock', async () => {
    for (let i = 0; i < INVITE_ATTEMPT_LIMIT; i += 1) {
      await store.recordFailure('parent-1');
    }
    await store.reset('parent-1');
    await expect(store.isLocked('parent-1')).resolves.toBe(false);
    await store.recordFailure('parent-1');
    await expect(store.isLocked('parent-1')).resolves.toBe(false);
  });

  it('tracks parents independently', async () => {
    for (let i = 0; i < INVITE_ATTEMPT_LIMIT; i += 1) {
      await store.recordFailure('parent-1');
    }
    await expect(store.isLocked('parent-1')).resolves.toBe(true);
    await expect(store.isLocked('parent-2')).resolves.toBe(false);
  });
});
