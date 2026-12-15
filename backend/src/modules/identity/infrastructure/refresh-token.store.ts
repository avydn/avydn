import { IdentityDomainError } from '../domain/identity.errors';

export const REFRESH_TOKEN_STORE = Symbol('REFRESH_TOKEN_STORE');

/** Concurrent refresh of the same jti is accepted this long after rotation. */
export const REFRESH_REUSE_GRACE_MS = 10_000;

export type RefreshSessionRecord = {
  jti: string;
  familyId: string;
  userId: string;
  expiresAt: number;
  consumedAt: number | null;
  replacedByJti: string | null;
};

export type ConsumeResult = {
  kind: 'rotated' | 'grace';
  userId: string;
  familyId: string;
  jti: string;
  expiresAt: number;
};

export interface RefreshTokenStore {
  create(
    userId: string,
    ttlMs: number,
    familyId?: string,
  ): Promise<RefreshSessionRecord>;
  consume(
    jti: string,
    userId: string,
    familyId: string,
    ttlMs: number,
  ): Promise<ConsumeResult>;
  revokeByJti(jti: string): Promise<void>;
  revokeFamily(familyId: string): Promise<void>;
  revokeAllForUser(userId: string): Promise<void>;
}

export function isWithinReuseGrace(
  consumedAt: number,
  now: number,
  graceMs = REFRESH_REUSE_GRACE_MS,
): boolean {
  return now - consumedAt <= graceMs;
}

export function invalidRefreshSession(): never {
  throw new IdentityDomainError(
    'UNAUTHORIZED',
    'Refresh session is no longer valid',
  );
}
