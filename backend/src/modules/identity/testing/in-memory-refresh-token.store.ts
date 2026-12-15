import { randomUUID } from 'crypto';
import {
  invalidRefreshSession,
  isWithinReuseGrace,
  type ConsumeResult,
  type RefreshSessionRecord,
  type RefreshTokenStore,
} from '../infrastructure/refresh-token.store';

export class InMemoryRefreshTokenStore implements RefreshTokenStore {
  private readonly sessions = new Map<string, RefreshSessionRecord>();

  constructor(private readonly clock: () => number = Date.now) {}

  create(
    userId: string,
    ttlMs: number,
    familyId?: string,
  ): Promise<RefreshSessionRecord> {
    return Promise.resolve(this.createSync(userId, ttlMs, familyId));
  }

  async consume(
    jti: string,
    userId: string,
    familyId: string,
    ttlMs: number,
  ): Promise<ConsumeResult> {
    this.pruneExpired();
    const now = this.clock();
    const session = this.sessions.get(jti);

    if (!session || session.userId !== userId) {
      await this.revokeFamily(familyId);
      invalidRefreshSession();
    }

    if (session.expiresAt <= now) {
      invalidRefreshSession();
    }

    if (session.familyId !== familyId) {
      await this.revokeFamily(session.familyId);
      await this.revokeFamily(familyId);
      invalidRefreshSession();
    }

    if (session.consumedAt === null) {
      const replacement = this.createSync(userId, ttlMs, session.familyId);
      session.consumedAt = now;
      session.replacedByJti = replacement.jti;
      this.sessions.set(jti, session);
      return {
        kind: 'rotated',
        userId,
        familyId: replacement.familyId,
        jti: replacement.jti,
        expiresAt: replacement.expiresAt,
      };
    }

    if (isWithinReuseGrace(session.consumedAt, now) && session.replacedByJti) {
      const replacement = this.sessions.get(session.replacedByJti);
      if (
        replacement &&
        replacement.consumedAt === null &&
        replacement.expiresAt > now
      ) {
        return {
          kind: 'grace',
          userId,
          familyId: replacement.familyId,
          jti: replacement.jti,
          expiresAt: replacement.expiresAt,
        };
      }
    }

    await this.revokeFamily(session.familyId);
    invalidRefreshSession();
  }

  async revokeByJti(jti: string): Promise<void> {
    const session = this.sessions.get(jti);
    if (session) await this.revokeFamily(session.familyId);
  }

  revokeFamily(familyId: string): Promise<void> {
    for (const [key, session] of this.sessions) {
      if (session.familyId === familyId) this.sessions.delete(key);
    }
    return Promise.resolve();
  }

  revokeAllForUser(userId: string): Promise<void> {
    for (const [key, session] of this.sessions) {
      if (session.userId === userId) this.sessions.delete(key);
    }
    return Promise.resolve();
  }

  private createSync(
    userId: string,
    ttlMs: number,
    familyId?: string,
  ): RefreshSessionRecord {
    this.pruneExpired();
    const now = this.clock();
    const session: RefreshSessionRecord = {
      jti: randomUUID(),
      familyId: familyId ?? randomUUID(),
      userId,
      expiresAt: now + ttlMs,
      consumedAt: null,
      replacedByJti: null,
    };
    this.sessions.set(session.jti, session);
    return { ...session };
  }

  private pruneExpired(): void {
    const now = this.clock();
    for (const [jti, session] of this.sessions) {
      if (session.expiresAt <= now) this.sessions.delete(jti);
    }
  }
}
