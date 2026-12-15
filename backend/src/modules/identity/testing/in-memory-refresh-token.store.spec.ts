import { IdentityDomainError } from '../domain/identity.errors';
import { REFRESH_REUSE_GRACE_MS } from '../infrastructure/refresh-token.store';
import { InMemoryRefreshTokenStore } from './in-memory-refresh-token.store';

const USER_ID = '11111111-1111-1111-1111-111111111111';
const OTHER_USER = '22222222-2222-2222-2222-222222222222';

describe('InMemoryRefreshTokenStore', () => {
  it('creates a session in a new family', async () => {
    const store = new InMemoryRefreshTokenStore();
    const session = await store.create(USER_ID, 60_000);

    expect(session.userId).toBe(USER_ID);
    expect(session.consumedAt).toBeNull();
    expect(session.familyId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });

  it('rotates once then allows a concurrent consume within the grace window', async () => {
    const store = new InMemoryRefreshTokenStore();
    const created = await store.create(USER_ID, 60_000);

    const [first, second] = await Promise.all([
      store.consume(created.jti, USER_ID, created.familyId, 60_000),
      store.consume(created.jti, USER_ID, created.familyId, 60_000),
    ]);

    const kinds = [first.kind, second.kind].sort();
    expect(kinds).toEqual(['grace', 'rotated']);
    expect(first.jti).toBe(second.jti);
    expect(first.familyId).toBe(created.familyId);
  });

  it('revokes the family when a consumed jti is reused after the grace window', async () => {
    let now = 1_000_000;
    const store = new InMemoryRefreshTokenStore(() => now);
    const created = await store.create(USER_ID, 60_000);
    const rotated = await store.consume(
      created.jti,
      USER_ID,
      created.familyId,
      60_000,
    );

    now += REFRESH_REUSE_GRACE_MS + 1;

    await expect(
      store.consume(created.jti, USER_ID, created.familyId, 60_000),
    ).rejects.toBeInstanceOf(IdentityDomainError);

    await expect(
      store.consume(rotated.jti, USER_ID, created.familyId, 60_000),
    ).rejects.toBeInstanceOf(IdentityDomainError);
  });

  it('rejects an expired session without rotating', async () => {
    let now = 1_000_000;
    const store = new InMemoryRefreshTokenStore(() => now);
    const created = await store.create(USER_ID, 1_000);
    now += 1_001;

    await expect(
      store.consume(created.jti, USER_ID, created.familyId, 1_000),
    ).rejects.toBeInstanceOf(IdentityDomainError);
  });

  it('revokes the presented family when the jti is unknown', async () => {
    const store = new InMemoryRefreshTokenStore();
    const created = await store.create(USER_ID, 60_000);

    await expect(
      store.consume(
        '33333333-3333-3333-3333-333333333333',
        USER_ID,
        created.familyId,
        60_000,
      ),
    ).rejects.toBeInstanceOf(IdentityDomainError);

    await expect(
      store.consume(created.jti, USER_ID, created.familyId, 60_000),
    ).rejects.toBeInstanceOf(IdentityDomainError);
  });

  it('does not rotate a session that belongs to another user', async () => {
    const store = new InMemoryRefreshTokenStore();
    const created = await store.create(USER_ID, 60_000);

    await expect(
      store.consume(created.jti, OTHER_USER, created.familyId, 60_000),
    ).rejects.toBeInstanceOf(IdentityDomainError);
  });
});
