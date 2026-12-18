import { Inject, Injectable, Optional } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  invalidRefreshSession,
  isWithinReuseGrace,
  type ConsumeResult,
  type RefreshSessionRecord,
  type RefreshTokenStore,
} from './refresh-token.store';

/** Optional clock override for time-dependent tests; defaults to Date.now. */
export const REFRESH_TOKEN_CLOCK = Symbol('REFRESH_TOKEN_CLOCK');

@Injectable()
export class PrismaRefreshTokenStore implements RefreshTokenStore {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(REFRESH_TOKEN_CLOCK)
    private readonly clock: () => number = Date.now,
  ) {}

  async create(
    userId: string,
    ttlMs: number,
    familyId?: string,
  ): Promise<RefreshSessionRecord> {
    await this.pruneExpired();
    const created = await this.prisma.refreshSession.create({
      data: {
        jti: randomUUID(),
        familyId: familyId ?? randomUUID(),
        userId,
        expiresAt: new Date(this.clock() + ttlMs),
      },
    });
    return this.toRecord(created);
  }

  async consume(
    jti: string,
    userId: string,
    familyId: string,
    ttlMs: number,
  ): Promise<ConsumeResult> {
    const now = new Date(this.clock());

    // #175: rejection paths that revoke rows must not throw inside
    // $transaction - Prisma would roll the deletes back and leave the family
    // (including the replacement token) alive. The transaction commits the
    // revoke while still holding the FOR UPDATE lock; the domain error is
    // thrown only after it.
    const outcome = await this.prisma.$transaction(
      async (tx): Promise<ConsumeResult | { kind: 'rejected' }> => {
        await tx.$queryRaw`
          SELECT 1 FROM "refresh_sessions" WHERE "jti" = CAST(${jti} AS UUID) FOR UPDATE
        `;

        const existing = await tx.refreshSession.findUnique({ where: { jti } });
        if (!existing || existing.userId !== userId) {
          await tx.refreshSession.deleteMany({ where: { familyId } });
          return { kind: 'rejected' };
        }

        if (existing.expiresAt.getTime() <= now.getTime()) {
          return { kind: 'rejected' };
        }

        if (existing.familyId !== familyId) {
          await tx.refreshSession.deleteMany({
            where: { familyId: { in: [existing.familyId, familyId] } },
          });
          return { kind: 'rejected' };
        }

        if (existing.consumedAt === null) {
          const replacement = await tx.refreshSession.create({
            data: {
              jti: randomUUID(),
              familyId: existing.familyId,
              userId,
              expiresAt: new Date(this.clock() + ttlMs),
            },
          });
          await tx.refreshSession.update({
            where: { jti },
            data: {
              consumedAt: now,
              replacedByJti: replacement.jti,
            },
          });
          return {
            kind: 'rotated' as const,
            userId,
            familyId: replacement.familyId,
            jti: replacement.jti,
            expiresAt: replacement.expiresAt.getTime(),
          };
        }

        if (
          isWithinReuseGrace(existing.consumedAt.getTime(), now.getTime()) &&
          existing.replacedByJti
        ) {
          const replacement = await tx.refreshSession.findUnique({
            where: { jti: existing.replacedByJti },
          });
          if (
            replacement &&
            replacement.consumedAt === null &&
            replacement.expiresAt.getTime() > now.getTime()
          ) {
            return {
              kind: 'grace' as const,
              userId,
              familyId: replacement.familyId,
              jti: replacement.jti,
              expiresAt: replacement.expiresAt.getTime(),
            };
          }
        }

        await tx.refreshSession.deleteMany({
          where: { familyId: existing.familyId },
        });
        return { kind: 'rejected' };
      },
    );

    if (outcome.kind === 'rejected') invalidRefreshSession();
    return outcome;
  }

  async revokeByJti(jti: string): Promise<void> {
    const session = await this.prisma.refreshSession.findUnique({
      where: { jti },
      select: { familyId: true },
    });
    if (session) await this.revokeFamily(session.familyId);
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshSession.deleteMany({ where: { familyId } });
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshSession.deleteMany({ where: { userId } });
  }

  private async pruneExpired(): Promise<void> {
    await this.prisma.refreshSession.deleteMany({
      where: { expiresAt: { lte: new Date(this.clock()) } },
    });
  }

  private toRecord(row: {
    jti: string;
    familyId: string;
    userId: string;
    expiresAt: Date;
    consumedAt: Date | null;
    replacedByJti: string | null;
  }): RefreshSessionRecord {
    return {
      jti: row.jti,
      familyId: row.familyId,
      userId: row.userId,
      expiresAt: row.expiresAt.getTime(),
      consumedAt: row.consumedAt ? row.consumedAt.getTime() : null,
      replacedByJti: row.replacedByJti,
    };
  }
}
