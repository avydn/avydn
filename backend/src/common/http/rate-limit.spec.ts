import { Controller, Get, HttpCode, Module, Post } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { SkipThrottle, Throttle, ThrottlerModule } from '@nestjs/throttler';
import {
  AUTH_RATE_LIMIT,
  CHAT_RATE_LIMIT,
  DEFAULT_RATE_LIMIT,
  RATE_LIMIT_CODE,
  RATE_LIMIT_MESSAGE,
} from './rate-limit';
import { ThrottlerBehindProxyGuard } from './throttler-behind-proxy.guard';
import { ThrottlerExceptionFilter } from './throttler-exception.filter';

@Controller('auth')
class AuthStubController {
  @Post('login')
  @HttpCode(200)
  @Throttle({
    default: { limit: AUTH_RATE_LIMIT.limit, ttl: AUTH_RATE_LIMIT.ttl },
  })
  login() {
    return { ok: true };
  }

  @Post('register')
  @Throttle({
    default: { limit: AUTH_RATE_LIMIT.limit, ttl: AUTH_RATE_LIMIT.ttl },
  })
  register() {
    return { ok: true };
  }

  @Post('refresh')
  @HttpCode(200)
  refresh() {
    return { ok: true };
  }
}

@Controller()
class HealthStubController {
  @SkipThrottle()
  @Get('health')
  health() {
    return { status: 'ok' };
  }
}

@Controller('conversations')
class ChatStubController {
  @Post(':id/messages')
  @HttpCode(200)
  @Throttle({
    default: { limit: CHAT_RATE_LIMIT.limit, ttl: CHAT_RATE_LIMIT.ttl },
  })
  send() {
    return { ok: true };
  }
}

@Module({
  imports: [
    ThrottlerModule.forRoot({
      errorMessage: RATE_LIMIT_MESSAGE,
      throttlers: [
        {
          name: 'default',
          ttl: DEFAULT_RATE_LIMIT.ttl,
          limit: DEFAULT_RATE_LIMIT.limit,
        },
      ],
    }),
  ],
  controllers: [AuthStubController, HealthStubController, ChatStubController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerBehindProxyGuard },
    { provide: APP_FILTER, useClass: ThrottlerExceptionFilter },
  ],
})
class RateLimitTestModule {}

async function hit(
  app: NestFastifyApplication,
  method: 'GET' | 'POST',
  url: string,
  ip?: string,
) {
  return app.inject({
    method,
    url,
    remoteAddress: ip,
  });
}

describe('HTTP rate limiting', () => {
  let app: NestFastifyApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [RateLimitTestModule],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter({ trustProxy: true }),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('returns 429 with RATE_LIMIT after repeated login attempts from one IP', async () => {
    const ip = '203.0.113.10';
    const statuses: number[] = [];
    for (let i = 0; i < AUTH_RATE_LIMIT.limit + 1; i += 1) {
      const response = await hit(app, 'POST', '/auth/login', ip);
      statuses.push(response.statusCode);
    }

    expect(
      statuses.slice(0, AUTH_RATE_LIMIT.limit).every((s) => s === 200),
    ).toBe(true);
    const blocked = statuses[AUTH_RATE_LIMIT.limit];
    expect(blocked).toBe(429);
    const last = await hit(app, 'POST', '/auth/login', ip);
    expect(JSON.parse(last.payload)).toMatchObject({
      statusCode: 429,
      code: RATE_LIMIT_CODE,
      message: RATE_LIMIT_MESSAGE,
    });
  });

  it('does not block a second IP when the first is throttled on register', async () => {
    const attacker = '198.51.100.20';
    for (let i = 0; i < AUTH_RATE_LIMIT.limit + 1; i += 1) {
      await hit(app, 'POST', '/auth/register', attacker);
    }

    const neighbour = await hit(app, 'POST', '/auth/register', '198.51.100.21');
    expect(neighbour.statusCode).toBe(201);
  });

  it('keeps refresh usable after a login burst (default ceiling, not auth ceiling)', async () => {
    const ip = '203.0.113.30';
    for (let i = 0; i < AUTH_RATE_LIMIT.limit + 1; i += 1) {
      await hit(app, 'POST', '/auth/login', ip);
    }

    const refresh = await hit(app, 'POST', '/auth/refresh', ip);
    expect(refresh.statusCode).toBe(200);
  });

  it('never throttles liveness checks', async () => {
    const ip = '203.0.113.40';
    for (let i = 0; i < AUTH_RATE_LIMIT.limit + 5; i += 1) {
      const response = await hit(app, 'GET', '/health', ip);
      expect(response.statusCode).toBe(200);
    }
  });

  it('does not let a forged leftmost X-Forwarded-For entry rotate the login bucket (#14)', async () => {
    // Same socket (the proxy) and same rightmost XFF entry (appended by the
    // nearest proxy); only the client-controlled leftmost entry varies.
    const socket = '172.18.0.5';
    const realClient = '203.0.113.60';
    const statuses: number[] = [];
    for (let i = 0; i < AUTH_RATE_LIMIT.limit + 1; i += 1) {
      const response = await app.inject({
        method: 'POST',
        url: '/auth/login',
        remoteAddress: socket,
        headers: { 'x-forwarded-for': `10.0.0.${i + 1}, ${realClient}` },
      });
      statuses.push(response.statusCode);
    }

    expect(
      statuses.slice(0, AUTH_RATE_LIMIT.limit).every((s) => s === 200),
    ).toBe(true);
    expect(statuses[AUTH_RATE_LIMIT.limit]).toBe(429);
  });

  it('gives distinct rightmost X-Forwarded-For clients separate buckets behind one proxy (#14)', async () => {
    const socket = '172.18.0.6';
    for (let i = 0; i < AUTH_RATE_LIMIT.limit + 1; i += 1) {
      await app.inject({
        method: 'POST',
        url: '/auth/login',
        remoteAddress: socket,
        headers: { 'x-forwarded-for': '198.51.100.70' },
      });
    }

    const neighbour = await app.inject({
      method: 'POST',
      url: '/auth/login',
      remoteAddress: socket,
      headers: { 'x-forwarded-for': '198.51.100.71' },
    });
    expect(neighbour.statusCode).toBe(200);
  });

  it('returns 429 after a burst of chat messages', async () => {
    const ip = '203.0.113.50';
    const url = '/conversations/11111111-1111-1111-1111-111111111111/messages';
    for (let i = 0; i < CHAT_RATE_LIMIT.limit; i += 1) {
      const response = await hit(app, 'POST', url, ip);
      expect(response.statusCode).toBe(200);
    }
    const blocked = await hit(app, 'POST', url, ip);
    expect(blocked.statusCode).toBe(429);
    const payload = JSON.parse(blocked.payload) as { code?: string };
    expect(payload.code).toBe(RATE_LIMIT_CODE);
  });
});
