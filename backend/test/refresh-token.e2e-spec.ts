import { randomUUID } from 'crypto';
import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { IdentityDomainError } from '../src/modules/identity/domain/identity.errors';
import { PrismaRefreshTokenStore } from '../src/modules/identity/infrastructure/prisma-refresh-token.store';
import { REFRESH_REUSE_GRACE_MS } from '../src/modules/identity/infrastructure/refresh-token.store';

const API = '/api/v1';
const TTL_MS = 60_000;

type AuthBody = {
  accessToken: string;
  refreshToken: string;
  user: { id: string };
};

/**
 * #137: the security-critical rotation/reuse logic in the REAL Prisma store
 * (`SELECT ... FOR UPDATE`, grace window, family revoke) had no automated
 * coverage - only the in-memory fake was tested. These tests run the real
 * implementation against PostgreSQL (integration CI job, `prisma migrate
 * deploy`) so a regression in the SQL cannot stay green.
 *
 * KNOWN BUG found by these tests: the family deletes in `consume()` run
 * inside `$transaction` and are followed by a thrown IdentityDomainError, so
 * Prisma rolls them back - reuse detection never actually revokes a family
 * (the in-memory store does). The `it.failing` cases below pin that gap; a
 * fix will make Jest report them as "passed unexpectedly" so they can be
 * promoted to plain `it`.
 */
describe('refresh token rotation and reuse detection on real PostgreSQL (#137)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let store: PrismaRefreshTokenStore;
  let userId: string;
  let httpEmail: string;
  /** Fake clock shared by the store under test. */
  let now: number;

  const advance = (ms: number) => {
    now += ms;
  };

  const familyCount = (familyId: string) =>
    prisma.refreshSession.count({ where: { familyId } });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter({ logger: false }),
    );
    app.setGlobalPrefix('api/v1', { exclude: ['health', 'ready'] });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    prisma = app.get(PrismaService);
    const user = await prisma.user.create({
      data: {
        email: `refresh-store-${randomUUID()}@novis.test`,
        role: 'student',
      },
    });
    userId = user.id;
  }, 60_000);

  beforeEach(async () => {
    now = Date.now();
    store = new PrismaRefreshTokenStore(prisma, () => now);
    await prisma.refreshSession.deleteMany({ where: { userId } });
  });

  afterAll(async () => {
    await prisma.refreshSession.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    if (httpEmail) {
      await prisma.user.deleteMany({ where: { email: httpEmail } });
    }
    await app.close();
  });

  it('rotates a fresh session: old row consumed, replacement row live', async () => {
    const created = await store.create(userId, TTL_MS);
    expect(created.consumedAt).toBeNull();

    const rotated = await store.consume(
      created.jti,
      userId,
      created.familyId,
      TTL_MS,
    );
    expect(rotated.kind).toBe('rotated');
    expect(rotated.jti).not.toBe(created.jti);
    expect(rotated.familyId).toBe(created.familyId);
    expect(rotated.userId).toBe(userId);

    const oldRow = await prisma.refreshSession.findUnique({
      where: { jti: created.jti },
    });
    const newRow = await prisma.refreshSession.findUnique({
      where: { jti: rotated.jti },
    });
    expect(oldRow?.consumedAt).not.toBeNull();
    expect(oldRow?.replacedByJti).toBe(rotated.jti);
    expect(newRow?.consumedAt).toBeNull();
    expect(newRow?.replacedByJti).toBeNull();
    expect(newRow?.familyId).toBe(created.familyId);
    expect(newRow?.userId).toBe(userId);
    expect(await familyCount(created.familyId)).toBe(2);
  });

  it('returns the same replacement for a reuse inside the grace window without revoking the family', async () => {
    const created = await store.create(userId, TTL_MS);
    const rotated = await store.consume(
      created.jti,
      userId,
      created.familyId,
      TTL_MS,
    );

    advance(5_000); // still < REFRESH_REUSE_GRACE_MS
    const reused = await store.consume(
      created.jti,
      userId,
      created.familyId,
      TTL_MS,
    );
    expect(reused).toMatchObject({
      kind: 'grace',
      jti: rotated.jti,
      familyId: created.familyId,
      userId,
    });
    expect(await familyCount(created.familyId)).toBe(2);
  });

  it('rejects a rotated token reused after the grace window', async () => {
    const created = await store.create(userId, TTL_MS);
    await store.consume(created.jti, userId, created.familyId, TTL_MS);

    advance(REFRESH_REUSE_GRACE_MS + 1);
    await expect(
      store.consume(created.jti, userId, created.familyId, TTL_MS),
    ).rejects.toBeInstanceOf(IdentityDomainError);
  });

  it.failing(
    'revokes the whole family on reuse after grace (known bug)',
    async () => {
      const created = await store.create(userId, TTL_MS);
      const rotated = await store.consume(
        created.jti,
        userId,
        created.familyId,
        TTL_MS,
      );

      advance(REFRESH_REUSE_GRACE_MS + 1);
      await expect(
        store.consume(created.jti, userId, created.familyId, TTL_MS),
      ).rejects.toBeInstanceOf(IdentityDomainError);

      // Intended behavior (in-memory parity): the whole family is gone and the
      // replacement token is dead too.
      expect(await familyCount(created.familyId)).toBe(0);
      await expect(
        store.consume(rotated.jti, userId, created.familyId, TTL_MS),
      ).rejects.toBeInstanceOf(IdentityDomainError);
    },
  );

  it('rejects a consume whose presented familyId does not match the session', async () => {
    const first = await store.create(userId, TTL_MS);
    const second = await store.create(userId, TTL_MS);
    expect(first.familyId).not.toBe(second.familyId);

    await expect(
      store.consume(first.jti, userId, second.familyId, TTL_MS),
    ).rejects.toBeInstanceOf(IdentityDomainError);
  });

  it.failing(
    'revokes both families on a familyId mismatch (known bug)',
    async () => {
      const first = await store.create(userId, TTL_MS);
      const second = await store.create(userId, TTL_MS);

      await expect(
        store.consume(first.jti, userId, second.familyId, TTL_MS),
      ).rejects.toBeInstanceOf(IdentityDomainError);

      expect(
        await prisma.refreshSession.count({
          where: { familyId: { in: [first.familyId, second.familyId] } },
        }),
      ).toBe(0);
    },
  );

  it('rejects an expired session without rotating it', async () => {
    const created = await store.create(userId, 1_000);
    advance(1_001);

    await expect(
      store.consume(created.jti, userId, created.familyId, TTL_MS),
    ).rejects.toBeInstanceOf(IdentityDomainError);

    const row = await prisma.refreshSession.findUnique({
      where: { jti: created.jti },
    });
    expect(row?.consumedAt).toBeNull();
    expect(row?.replacedByJti).toBeNull();
    expect(await familyCount(created.familyId)).toBe(1);
  });

  it('rejects consumption after revokeByJti and revokeAllForUser (logout / password reset)', async () => {
    const byJti = await store.create(userId, TTL_MS);
    await store.revokeByJti(byJti.jti);
    await expect(
      store.consume(byJti.jti, userId, byJti.familyId, TTL_MS),
    ).rejects.toBeInstanceOf(IdentityDomainError);

    const forUser = await store.create(userId, TTL_MS);
    await store.revokeAllForUser(userId);
    await expect(
      store.consume(forUser.jti, userId, forUser.familyId, TTL_MS),
    ).rejects.toBeInstanceOf(IdentityDomainError);
  });

  it('serializes concurrent refreshes of the same token: one rotation, the rest grace', async () => {
    const created = await store.create(userId, TTL_MS);

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        store.consume(created.jti, userId, created.familyId, TTL_MS),
      ),
    );

    expect(results.filter((result) => result.kind === 'rotated')).toHaveLength(
      1,
    );
    expect(new Set(results.map((result) => result.jti))).toHaveProperty(
      'size',
      1,
    );
    expect(await familyCount(created.familyId)).toBe(2);
  });

  it('does not double-rotate a row already consumed by an open transaction (FOR UPDATE)', async () => {
    const created = await store.create(userId, TTL_MS);

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let locked!: () => void;
    const acquired = new Promise<void>((resolve) => {
      locked = resolve;
    });
    // Consume the row (and keep the row lock) in a separate transaction.
    const holder = prisma.$transaction(async (tx) => {
      await tx.refreshSession.update({
        where: { jti: created.jti },
        data: {
          consumedAt: new Date(now - REFRESH_REUSE_GRACE_MS - 1_000),
        },
      });
      locked();
      await gate;
    });

    try {
      await acquired;
      const pending = store.consume(
        created.jti,
        userId,
        created.familyId,
        TTL_MS,
      );
      await new Promise((resolve) => setTimeout(resolve, 300));
      release();
      await holder;
      // The lock makes consume observe the committed consumedAt and reject;
      // without FOR UPDATE it would read stale null and rotate the row again.
      await expect(pending).rejects.toBeInstanceOf(IdentityDomainError);
    } finally {
      release();
      await holder.catch(() => undefined);
    }
  }, 30_000);

  it('rejects a consume with an unknown jti', async () => {
    const created = await store.create(userId, TTL_MS);
    await expect(
      store.consume(randomUUID(), userId, created.familyId, TTL_MS),
    ).rejects.toBeInstanceOf(IdentityDomainError);
  });

  it.failing(
    'revokes the presented family for an unknown jti (known bug)',
    async () => {
      const created = await store.create(userId, TTL_MS);

      await expect(
        store.consume(randomUUID(), userId, created.familyId, TTL_MS),
      ).rejects.toBeInstanceOf(IdentityDomainError);

      expect(await familyCount(created.familyId)).toBe(0);
    },
  );

  it('rotates over HTTP via /auth/refresh and logout kills the rotated session', async () => {
    httpEmail = `refresh-http-${randomUUID()}@novis.test`;
    const registered = await app.inject({
      method: 'POST',
      url: `${API}/auth/register`,
      payload: {
        email: httpEmail,
        password: 'ci-pass-1234',
        fullName: 'ولی آزمون',
        role: 'parent',
        acceptedTerms: true,
      },
    });
    expect(registered.statusCode).toBe(201);
    const session = JSON.parse(registered.payload) as AuthBody;

    const refreshed = await app.inject({
      method: 'POST',
      url: `${API}/auth/refresh`,
      payload: { refreshToken: session.refreshToken },
    });
    expect(refreshed.statusCode).toBe(200);
    const rotated = JSON.parse(refreshed.payload) as AuthBody;
    expect(rotated.refreshToken).not.toBe(session.refreshToken);

    const me = await app.inject({
      method: 'GET',
      url: `${API}/me`,
      headers: { authorization: `Bearer ${rotated.accessToken}` },
    });
    expect(me.statusCode).toBe(200);

    const loggedOut = await app.inject({
      method: 'POST',
      url: `${API}/auth/logout`,
      payload: { refreshToken: rotated.refreshToken },
    });
    expect(loggedOut.statusCode).toBe(200);
    expect(JSON.parse(loggedOut.payload)).toEqual({ ok: true });

    const afterLogout = await app.inject({
      method: 'POST',
      url: `${API}/auth/refresh`,
      payload: { refreshToken: rotated.refreshToken },
    });
    expect(afterLogout.statusCode).toBe(401);
    expect(JSON.parse(afterLogout.payload)).toMatchObject({
      code: 'UNAUTHORIZED',
    });
  }, 30_000);
});
