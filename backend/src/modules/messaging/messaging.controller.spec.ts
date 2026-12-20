import {
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AuthGuard, AUTH_USER_KEY, type AuthUser } from '../../common/auth';
import { MessagingFacade } from './application/messaging.facade';
import { MessagingController } from './messaging.controller';

class TestAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string };
      [AUTH_USER_KEY]?: AuthUser;
    }>();
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException();
    }
    const raw = header.slice('Bearer '.length).trim();
    const [id, role] = raw.split(':');
    if (!id || !role) throw new UnauthorizedException();
    request[AUTH_USER_KEY] = {
      id,
      role: role as AuthUser['role'],
      email: `${role}@novis.app`,
      status: 'active',
    };
    return true;
  }
}

const STUDENT_HEADER = 'Bearer student-1:student';

const opened = {
  id: 'thread-opened',
  subject: 'پشتیبانی Novis (دمو)',
  lastMessageAt: '2026-01-01T10:00:00.000Z',
  unreadCount: 1,
  preview: 'سلام! من پشتیبانی دموی Novis هستم.',
  participants: [
    { userId: 'student-1', role: 'student', displayName: 'دانش‌آموز' },
    { userId: 'support-1', role: 'support', displayName: 'پشتیبانی' },
  ],
};

// Newest by lastMessageAt, so a positional lookup would pick this one instead.
const newest = {
  ...opened,
  id: 'thread-newest',
  lastMessageAt: '2026-01-02T10:00:00.000Z',
};

describe('MessagingController (http)', () => {
  let app: NestFastifyApplication;
  let facade: {
    openSupportThread: jest.Mock;
    listThreads: jest.Mock;
  };

  beforeEach(async () => {
    facade = {
      openSupportThread: jest.fn(),
      listThreads: jest.fn(),
    };
    const moduleRef = await Test.createTestingModule({
      controllers: [MessagingController],
      providers: [{ provide: MessagingFacade, useValue: facade }],
    })
      .overrideGuard(AuthGuard)
      .useClass(TestAuthGuard)
      .compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('returns the opened thread instead of the first listed thread', async () => {
    facade.openSupportThread.mockResolvedValue({
      thread: opened,
      created: false,
    });
    facade.listThreads.mockResolvedValue([newest, opened]);

    const response = await app.inject({
      method: 'POST',
      url: '/messaging/threads',
      headers: { authorization: STUDENT_HEADER },
      payload: { subject: opened.subject },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ thread: opened, created: false });
    expect(facade.openSupportThread).toHaveBeenCalledTimes(1);
    expect(facade.listThreads).not.toHaveBeenCalled();
  });

  it('responds 201 when the support thread was created', async () => {
    facade.openSupportThread.mockResolvedValue({
      thread: opened,
      created: true,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/messaging/threads',
      headers: { authorization: STUDENT_HEADER },
      payload: {},
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({ thread: opened, created: true });
    expect(facade.listThreads).not.toHaveBeenCalled();
  });
});
