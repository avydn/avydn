import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { AUTH_USER_KEY, type AuthUser } from './auth-user';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type AccessPayload = {
  sub?: string;
  role?: string;
  email?: string | null;
  typ?: string;
};

/**
 * Validates Bearer access JWT. In development/test only, also accepts
 * `Authorization: Bearer <user-uuid>` for local tooling.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string };
      [AUTH_USER_KEY]?: AuthUser;
    }>();

    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Authentication required');
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedException('Authentication required');
    }

    const fromJwt = await this.tryJwt(token);
    if (fromJwt) {
      request[AUTH_USER_KEY] = fromJwt;
      return true;
    }

    const nodeEnv = this.config.get<string>('app.nodeEnv');
    if (nodeEnv === 'development' || nodeEnv === 'test') {
      const fromUuid = await this.tryUuidBearer(token);
      if (fromUuid) {
        request[AUTH_USER_KEY] = fromUuid;
        return true;
      }
    }

    throw new UnauthorizedException('Invalid or inactive session');
  }

  private async tryJwt(token: string): Promise<AuthUser | null> {
    try {
      const payload = await this.jwt.verifyAsync<AccessPayload>(token, {
        secret: this.config.getOrThrow<string>('app.jwt.accessSecret'),
        algorithms: ['HS256'],
      });
      if (payload.typ !== 'access' || !payload.sub) return null;
      return this.loadUser(payload.sub);
    } catch {
      return null;
    }
  }

  private async tryUuidBearer(token: string): Promise<AuthUser | null> {
    if (!UUID_RE.test(token)) return null;
    return this.loadUser(token);
  }

  private async loadUser(userId: string): Promise<AuthUser | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, email: true, status: true },
    });

    if (!user || user.status === 'suspended' || user.status === 'inactive') {
      return null;
    }

    return {
      id: user.id,
      role: user.role,
      email: user.email,
      status: user.status,
    };
  }
}
