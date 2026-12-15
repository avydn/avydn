import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { IdentityDomainError } from '../domain/identity.errors';
import { TokenService, parseTtlToMs } from './token.service';
import { InMemoryRefreshTokenStore } from '../testing/in-memory-refresh-token.store';

const USER = {
  id: '11111111-1111-1111-1111-111111111111',
  role: 'student',
  email: 'student@novis.app',
};

function configService(): ConfigService {
  const values: Record<string, string> = {
    'app.jwt.accessSecret': 'test-access-secret-1',
    'app.jwt.refreshSecret': 'test-refresh-secret-2',
    'app.jwt.accessTtl': '15m',
    'app.jwt.refreshTtl': '7d',
  };
  return {
    getOrThrow: (key: string) => {
      const value = values[key];
      if (value === undefined) throw new Error(`Missing ${key}`);
      return value;
    },
  } as unknown as ConfigService;
}

function createService(store = new InMemoryRefreshTokenStore()) {
  return {
    store,
    tokens: new TokenService(new JwtService(), configService(), store),
  };
}

describe('parseTtlToMs', () => {
  it('parses second, minute, hour, and day units', () => {
    expect(parseTtlToMs('30s')).toBe(30_000);
    expect(parseTtlToMs('15m')).toBe(15 * 60_000);
    expect(parseTtlToMs('2h')).toBe(2 * 3_600_000);
    expect(parseTtlToMs('7d')).toBe(7 * 86_400_000);
  });

  it('throws on an invalid TTL instead of falling back', () => {
    expect(() => parseTtlToMs('7days')).toThrow(/Invalid JWT TTL/);
    expect(() => parseTtlToMs('15')).toThrow(/Invalid JWT TTL/);
    expect(() => parseTtlToMs('')).toThrow(/Invalid JWT TTL/);
  });
});

describe('TokenService', () => {
  it('issues access and refresh JWTs with distinct types and secrets', async () => {
    const { tokens } = createService();
    const issued = await tokens.issueTokens(USER);

    const access = await tokens.verifyAccessToken(issued.accessToken);
    const refresh = await tokens.verifyRefreshToken(issued.refreshToken);

    expect(access.typ).toBe('access');
    expect(access.sub).toBe(USER.id);
    expect(refresh.typ).toBe('refresh');
    expect(refresh.jti).toBeTruthy();
    expect(refresh.fam).toBeTruthy();
    await expect(
      tokens.verifyRefreshToken(issued.accessToken),
    ).rejects.toBeInstanceOf(IdentityDomainError);
    await expect(
      tokens.verifyAccessToken(issued.refreshToken),
    ).rejects.toBeInstanceOf(IdentityDomainError);
  });

  it('rotates a refresh token and accepts a second use within the grace window', async () => {
    const { tokens } = createService();
    const issued = await tokens.issueTokens(USER);

    const [first, second] = await Promise.all([
      tokens.rotateRefreshToken(issued.refreshToken, USER),
      tokens.rotateRefreshToken(issued.refreshToken, USER),
    ]);

    const issuedPayload = await tokens.verifyRefreshToken(issued.refreshToken);
    const firstPayload = await tokens.verifyRefreshToken(first.refreshToken);
    const secondPayload = await tokens.verifyRefreshToken(second.refreshToken);
    expect(firstPayload.jti).toBe(secondPayload.jti);
    expect(firstPayload.jti).not.toBe(issuedPayload.jti);
    expect(firstPayload.fam).toBe(issuedPayload.fam);
  });

  it('rejects reuse of a rotated refresh token after the grace window', async () => {
    let now = 1_000_000;
    const store = new InMemoryRefreshTokenStore(() => now);
    const { tokens } = createService(store);
    const issued = await tokens.issueTokens(USER);
    await tokens.rotateRefreshToken(issued.refreshToken, USER);

    now += 11_000;

    await expect(
      tokens.rotateRefreshToken(issued.refreshToken, USER),
    ).rejects.toBeInstanceOf(IdentityDomainError);
  });

  it('ignores unsigned tokens on logout and revokes a valid refresh family', async () => {
    const store = new InMemoryRefreshTokenStore();
    const revokeSpy = jest.spyOn(store, 'revokeFamily');
    const { tokens } = createService(store);

    await tokens.revokeRefreshToken('not-a-jwt');
    expect(revokeSpy).not.toHaveBeenCalled();

    const issued = await tokens.issueTokens(USER);
    await tokens.revokeRefreshToken(issued.refreshToken);
    expect(revokeSpy).toHaveBeenCalled();

    await expect(
      tokens.rotateRefreshToken(issued.refreshToken, USER),
    ).rejects.toBeInstanceOf(IdentityDomainError);
  });
});
