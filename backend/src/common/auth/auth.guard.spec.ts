import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthGuard } from './auth.guard';
import { AUTH_USER_KEY } from './auth-user';
import type { PrismaService } from '../../prisma/prisma.service';

function mockContext(authorization?: string): ExecutionContext {
  const request: {
    headers: { authorization?: string };
    [AUTH_USER_KEY]?: unknown;
  } = {
    headers: authorization ? { authorization } : {},
  };

  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as ExecutionContext;
}

describe('AuthGuard', () => {
  const userId = '11111111-1111-1111-1111-111111111111';

  function createGuard(opts: {
    nodeEnv: string;
    findUnique?: jest.Mock;
    verifyAsync?: jest.Mock;
  }) {
    const prisma = {
      user: {
        findUnique:
          opts.findUnique ??
          jest.fn().mockResolvedValue({
            id: userId,
            role: 'student',
            email: 'student@novis.app',
            status: 'active',
          }),
      },
    } as unknown as PrismaService;

    const config = {
      get: jest.fn((key: string) =>
        key === 'app.nodeEnv' ? opts.nodeEnv : undefined,
      ),
      getOrThrow: jest.fn((key: string) => {
        if (key === 'app.jwt.accessSecret') return 'test-access-secret';
        throw new Error(`Missing ${key}`);
      }),
    } as unknown as ConfigService;

    const jwt = {
      verifyAsync:
        opts.verifyAsync ??
        jest.fn().mockRejectedValue(new Error('invalid token')),
    } as unknown as JwtService;

    return new AuthGuard(prisma, config, jwt);
  }

  it('rejects UUID bearer auth in production when JWT is invalid', async () => {
    const guard = createGuard({ nodeEnv: 'production' });

    await expect(
      guard.canActivate(mockContext(`Bearer ${userId}`)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects UUID bearer auth in staging when JWT is invalid', async () => {
    await expect(
      createGuard({ nodeEnv: 'staging' }).canActivate(
        mockContext(`Bearer ${userId}`),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects non-JWT non-UUID bearer tokens in development', async () => {
    const guard = createGuard({ nodeEnv: 'development' });

    await expect(
      guard.canActivate(mockContext('Bearer not-a-uuid')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('accepts a valid UUID bearer in development', async () => {
    const findUnique = jest.fn().mockResolvedValue({
      id: userId,
      role: 'student',
      email: 'student@novis.app',
      status: 'active',
    });
    const guard = createGuard({ nodeEnv: 'development', findUnique });
    const context = mockContext(`Bearer ${userId}`);

    await expect(guard.canActivate(context)).resolves.toBe(true);
    const request = context.switchToHttp().getRequest<{
      [AUTH_USER_KEY]?: { id: string };
    }>();
    expect(request[AUTH_USER_KEY]?.id).toBe(userId);
    expect(findUnique).toHaveBeenCalled();
  });

  it('accepts UUID bearer in test environment', async () => {
    const guard = createGuard({ nodeEnv: 'test' });
    await expect(
      guard.canActivate(mockContext(`Bearer ${userId}`)),
    ).resolves.toBe(true);
  });

  it('accepts a valid access JWT in production', async () => {
    const findUnique = jest.fn().mockResolvedValue({
      id: userId,
      role: 'student',
      email: 'student@novis.app',
      status: 'active',
    });
    const verifyAsync = jest.fn().mockResolvedValue({
      sub: userId,
      role: 'student',
      email: 'student@novis.app',
      typ: 'access',
    });
    const guard = createGuard({
      nodeEnv: 'production',
      findUnique,
      verifyAsync,
    });
    const context = mockContext('Bearer jwt.token.here');

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(verifyAsync).toHaveBeenCalledWith(
      'jwt.token.here',
      expect.objectContaining({
        secret: 'test-access-secret',
        algorithms: ['HS256'],
      }),
    );
    const request = context.switchToHttp().getRequest<{
      [AUTH_USER_KEY]?: { id: string };
    }>();
    expect(request[AUTH_USER_KEY]?.id).toBe(userId);
  });

  it('rejects missing authorization header', async () => {
    const guard = createGuard({ nodeEnv: 'development' });
    await expect(guard.canActivate(mockContext())).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
