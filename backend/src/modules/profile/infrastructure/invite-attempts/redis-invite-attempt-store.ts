import { OnApplicationShutdown } from '@nestjs/common';
import type { Redis } from 'ioredis';
import {
  INVITE_ATTEMPT_LIMIT,
  INVITE_ATTEMPT_WINDOW_MS,
  type InviteAttemptStore,
} from './invite-attempt-store';

const WINDOW_SECONDS = Math.ceil(INVITE_ATTEMPT_WINDOW_MS / 1000);

// Atomic: count the failure in the fixed window and, at the limit, swap the
// counter for a lock key living out the same window.
const RECORD_FAILURE_SCRIPT = `
local failures = redis.call('INCR', KEYS[1])
if failures == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[2])
end
if failures >= tonumber(ARGV[1]) then
  redis.call('SET', KEYS[2], '1', 'EX', ARGV[2])
  redis.call('DEL', KEYS[1])
end
return failures
`;

/**
 * Redis InviteAttemptStore (#23). Redis errors propagate to the caller:
 * invite linking fails closed while Redis is down (linking is the only
 * caller), instead of silently opening the guessing window back up.
 */
export class RedisInviteAttemptStore
  implements InviteAttemptStore, OnApplicationShutdown
{
  constructor(private readonly redis: Redis) {}

  async isLocked(parentId: string): Promise<boolean> {
    return (await this.redis.exists(this.lockKey(parentId))) === 1;
  }

  async recordFailure(parentId: string): Promise<void> {
    await this.redis.eval(
      RECORD_FAILURE_SCRIPT,
      2,
      this.counterKey(parentId),
      this.lockKey(parentId),
      String(INVITE_ATTEMPT_LIMIT),
      String(WINDOW_SECONDS),
    );
  }

  async reset(parentId: string): Promise<void> {
    await this.redis.del(this.counterKey(parentId), this.lockKey(parentId));
  }

  // Quit in the shutdown phase, not onModuleDestroy (#25): Nest destroys
  // modules before closing HTTP, and in-flight requests must keep using
  // this store while they drain.
  async onApplicationShutdown(): Promise<void> {
    try {
      await this.redis.quit();
    } catch {
      this.redis.disconnect();
    }
  }

  private counterKey(parentId: string): string {
    return `novis:profile:invite-attempts:${parentId}`;
  }

  private lockKey(parentId: string): string {
    return `novis:profile:invite-lock:${parentId}`;
  }
}
