import {
  BeforeApplicationShutdown,
  Body,
  Controller,
  Get,
  Injectable,
  Post,
  Req,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { IsString } from 'class-validator';
import type { FastifyRequest } from 'fastify';
import { configureApp } from './app.setup';

class EchoDto {
  @IsString()
  name!: string;
}

@Controller('echo')
class EchoController {
  @Get('ping')
  ping() {
    return { ok: true };
  }

  @Post()
  echo(@Body() body: EchoDto) {
    return body;
  }

  @Post('file')
  async file(@Req() request: FastifyRequest) {
    const part = await request.file();
    if (!part) return { missing: true };
    const bytes = await part.toBuffer();
    return {
      filename: part.filename,
      mime: part.mimetype,
      size: bytes.length,
    };
  }
}

@Controller('health')
class HealthController {
  @Get()
  health() {
    return { status: 'ok' };
  }
}

@Injectable()
class LifecycleProbe implements BeforeApplicationShutdown {
  readonly signals: Array<string | undefined> = [];

  beforeApplicationShutdown(signal?: string): void {
    this.signals.push(signal);
  }
}

function multipartPayload(fileBytes: Buffer): {
  boundary: string;
  body: Buffer;
} {
  const boundary = '----app-setup-spec-boundary';
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="homework.png"\r\nContent-Type: image/png\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return { boundary, body: Buffer.concat([head, fileBytes, tail]) };
}

async function createApp(): Promise<NestFastifyApplication> {
  const moduleRef = await Test.createTestingModule({
    controllers: [EchoController, HealthController],
    providers: [
      LifecycleProbe,
      {
        provide: ConfigService,
        useValue: {
          getOrThrow: (key: string) =>
            key === 'app.apiPrefix' ? 'api/v1' : undefined,
        },
      },
    ],
  }).compile();

  return moduleRef.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter({ logger: false }),
  );
}

describe('configureApp request pipeline (#140)', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await createApp();
    await configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('applies the configured prefix but keeps health unprefixed', async () => {
    const health = await app.inject({ method: 'GET', url: '/health' });
    expect(health.statusCode).toBe(200);

    const prefixedHealth = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
    });
    expect(prefixedHealth.statusCode).toBe(404);

    const ping = await app.inject({ method: 'GET', url: '/api/v1/echo/ping' });
    expect(ping.statusCode).toBe(200);
    expect(JSON.parse(ping.payload)).toEqual({ ok: true });
  });

  it('installs the whitelisting validation pipe', async () => {
    const rejected = await app.inject({
      method: 'POST',
      url: '/api/v1/echo',
      payload: { name: 'ok', unexpected: true },
    });
    expect(rejected.statusCode).toBe(400);

    const accepted = await app.inject({
      method: 'POST',
      url: '/api/v1/echo',
      payload: { name: 'ok' },
    });
    expect(accepted.statusCode).toBe(201);
    expect(JSON.parse(accepted.payload)).toEqual({ name: 'ok' });
  });

  it('registers multipart so file uploads parse', async () => {
    const fileBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x6e, 0x6f, 0x76, 0x69,
      0x73,
    ]);
    const { boundary, body } = multipartPayload(fileBytes);

    const uploaded = await app.inject({
      method: 'POST',
      url: '/api/v1/echo/file',
      headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload: body,
    });
    expect(uploaded.statusCode).toBe(201);
    expect(JSON.parse(uploaded.payload)).toEqual({
      filename: 'homework.png',
      mime: 'image/png',
      size: fileBytes.length,
    });
  });
});

describe('configureApp shutdown hooks (#25/#140)', () => {
  it('leaves SIGTERM/SIGINT hooks off by default', async () => {
    const app = await createApp();
    const hooks = jest
      .spyOn(app, 'enableShutdownHooks')
      .mockImplementation(() => app);

    await configureApp(app);
    await app.init();
    expect(hooks).not.toHaveBeenCalled();

    await app.close();
    hooks.mockRestore();
  });

  it('enables SIGTERM/SIGINT with useProcessExit on request', async () => {
    const app = await createApp();
    const hooks = jest
      .spyOn(app, 'enableShutdownHooks')
      .mockImplementation(() => app);

    await configureApp(app, { shutdownHooks: true });
    await app.init();
    expect(hooks).toHaveBeenCalledWith(['SIGTERM', 'SIGINT'], {
      useProcessExit: true,
    });

    await app.close();
    expect(app.get(LifecycleProbe).signals).toHaveLength(1);
    hooks.mockRestore();
  });
});
