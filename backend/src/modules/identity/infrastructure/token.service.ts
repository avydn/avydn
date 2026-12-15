import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { IdentityDomainError } from '../domain/identity.errors';
import {
  REFRESH_TOKEN_STORE,
  type RefreshTokenStore,
} from './refresh-token.store';

const JWT_ALG = 'HS256' as const;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AccessTokenPayload = {
  sub: string;
  role: string;
  email: string | null;
  typ: 'access';
};

export type RefreshTokenPayload = {
  sub: string;
  jti: string;
  fam: string;
  typ: 'refresh';
};

export type IssuedTokens = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
};

export type TokenUser = {
  id: string;
  role: string;
  email: string | null;
};

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @Inject(REFRESH_TOKEN_STORE)
    private readonly refreshStore: RefreshTokenStore,
  ) {}

  async issueTokens(user: TokenUser): Promise<IssuedTokens> {
    const { accessTtlMs, refreshTtlMs } = this.ttls();
    const session = await this.refreshStore.create(user.id, refreshTtlMs);
    return this.signPair(user, session, accessTtlMs);
  }

  async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    try {
      const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, {
        secret: this.accessSecret(),
        algorithms: [JWT_ALG],
      });
      if (payload.typ !== 'access' || !payload.sub) {
        throw new IdentityDomainError('UNAUTHORIZED', 'Invalid access token');
      }
      return payload;
    } catch (err) {
      if (err instanceof IdentityDomainError) throw err;
      throw new IdentityDomainError(
        'UNAUTHORIZED',
        'Invalid or expired access token',
      );
    }
  }

  async verifyRefreshToken(token: string): Promise<RefreshTokenPayload> {
    let payload: RefreshTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<RefreshTokenPayload>(token, {
        secret: this.refreshSecret(),
        algorithms: [JWT_ALG],
      });
    } catch {
      throw new IdentityDomainError(
        'UNAUTHORIZED',
        'Invalid or expired refresh token',
      );
    }

    if (
      payload.typ !== 'refresh' ||
      !payload.sub ||
      !payload.jti ||
      !payload.fam ||
      !UUID_RE.test(payload.jti) ||
      !UUID_RE.test(payload.fam)
    ) {
      throw new IdentityDomainError('UNAUTHORIZED', 'Invalid refresh token');
    }

    return payload;
  }

  async rotateRefreshToken(
    refreshToken: string,
    user: TokenUser,
  ): Promise<IssuedTokens> {
    const payload = await this.verifyRefreshToken(refreshToken);
    if (payload.sub !== user.id) {
      await this.refreshStore.revokeFamily(payload.fam);
      throw new IdentityDomainError(
        'UNAUTHORIZED',
        'Refresh session is no longer valid',
      );
    }

    const { accessTtlMs, refreshTtlMs } = this.ttls();
    const consumed = await this.refreshStore.consume(
      payload.jti,
      payload.sub,
      payload.fam,
      refreshTtlMs,
    );
    return this.signPair(user, consumed, accessTtlMs);
  }

  async revokeRefreshToken(refreshToken: string): Promise<void> {
    try {
      const payload = await this.verifyRefreshToken(refreshToken);
      await this.refreshStore.revokeFamily(payload.fam);
    } catch {
      // ignore malformed or expired tokens on logout
    }
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.refreshStore.revokeFamily(familyId);
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.refreshStore.revokeAllForUser(userId);
  }

  private async signPair(
    user: TokenUser,
    session: { jti: string; familyId: string; expiresAt: number },
    accessTtlMs: number,
  ): Promise<IssuedTokens> {
    const remainingRefreshSec = Math.max(
      1,
      Math.floor((session.expiresAt - Date.now()) / 1000),
    );

    const accessToken = await this.jwt.signAsync(
      {
        sub: user.id,
        role: user.role,
        email: user.email,
        typ: 'access',
      } satisfies AccessTokenPayload,
      {
        secret: this.accessSecret(),
        algorithm: JWT_ALG,
        expiresIn: accessTtlMs / 1000,
      },
    );

    const refreshToken = await this.jwt.signAsync(
      {
        sub: user.id,
        jti: session.jti,
        fam: session.familyId,
        typ: 'refresh',
      } satisfies RefreshTokenPayload,
      {
        secret: this.refreshSecret(),
        algorithm: JWT_ALG,
        expiresIn: remainingRefreshSec,
      },
    );

    return {
      accessToken,
      refreshToken,
      expiresAt: Date.now() + accessTtlMs,
    };
  }

  private ttls() {
    return {
      accessTtlMs: parseTtlToMs(
        this.config.getOrThrow<string>('app.jwt.accessTtl'),
      ),
      refreshTtlMs: parseTtlToMs(
        this.config.getOrThrow<string>('app.jwt.refreshTtl'),
      ),
    };
  }

  private accessSecret(): string {
    return this.config.getOrThrow<string>('app.jwt.accessSecret');
  }

  private refreshSecret(): string {
    return this.config.getOrThrow<string>('app.jwt.refreshSecret');
  }
}

export function parseTtlToMs(ttl: string): number {
  const match = /^(\d+)([smhd])$/i.exec(ttl.trim());
  if (!match) {
    throw new Error(
      `Invalid JWT TTL "${ttl}"; expected a duration like 15m or 7d`,
    );
  }
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };
  return amount * multipliers[unit];
}
