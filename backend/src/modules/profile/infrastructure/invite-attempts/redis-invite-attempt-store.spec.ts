import type { Redis } from 'ioredis';
import {
  INVITE_ATTEMPT_LIMIT,
  INVITE_ATTEMPT_WINDOW_MS,
} from './invite-attempt-store';
import { RedisInviteAttemptStore } from './redis-invite-attempt-store';

function fakeRedis() {
  return {
    exists: jest.fn(() => Promise.resolve(0)),
    eval: jest.fn(() => Promise.resolve(1)),
    del: jest.fn(() => Promise.resolve(2)),
    quit: jest.fn(() => Promise.resolve('OK')),
    disconnect: jest.fn(),
  };
}

describe('RedisInviteAttemptStore', () => {
  it('checks the lock key', async () => {
    const redis = fakeRedis();
    const store = new RedisInviteAttemptStore(redis as unknown as Redis);

    await expect(store.isLocked('parent-1')).resolves.toBe(false);
    expect(redis.exists).toHaveBeenCalledWith(
      'novis:profile:invite-lock:parent-1',
    );
  });

  it('records failures atomically against counter and lock keys', async () => {
    const redis = fakeRedis();
    const store = new RedisInviteAttemptStore(redis as unknown as Redis);

    await store.recordFailure('parent-1');

    expect(redis.eval).toHaveBeenCalledTimes(1);
    const args = redis.eval.mock.calls[0] as unknown[];
    expect(args[1]).toBe(2);
    expect(args[2]).toBe('novis:profile:invite-attempts:parent-1');
    expect(args[3]).toBe('novis:profile:invite-lock:parent-1');
    expect(args[4]).toBe(String(INVITE_ATTEMPT_LIMIT));
    expect(args[5]).toBe(String(INVITE_ATTEMPT_WINDOW_MS / 1000));
  });

  it('quits Redis on application shutdown, not module destroy (#25)', async () => {
    const redis = fakeRedis();
    const store = new RedisInviteAttemptStore(redis as unknown as Redis);

    await store.onApplicationShutdown();

    expect(redis.quit).toHaveBeenCalledTimes(1);
    expect(redis.disconnect).not.toHaveBeenCalled();
    expect(
      (store as { onModuleDestroy?: unknown }).onModuleDestroy,
    ).toBeUndefined();
  });

  it('disconnects when quit fails during shutdown', async () => {
    const redis = fakeRedis();
    redis.quit.mockRejectedValue(new Error('connection closing'));
    const store = new RedisInviteAttemptStore(redis as unknown as Redis);

    await store.onApplicationShutdown();

    expect(redis.disconnect).toHaveBeenCalledTimes(1);
  });

  it('reset deletes counter and lock keys', async () => {
    const redis = fakeRedis();
    const store = new RedisInviteAttemptStore(redis as unknown as Redis);

    await store.reset('parent-1');

    expect(redis.del).toHaveBeenCalledWith(
      'novis:profile:invite-attempts:parent-1',
      'novis:profile:invite-lock:parent-1',
    );
  });
});
