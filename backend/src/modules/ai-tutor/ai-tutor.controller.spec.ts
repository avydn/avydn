import {
  CanActivate,
  ExecutionContext,
  ShutdownSignal,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AuthGuard, AUTH_USER_KEY, type AuthUser } from '../../common/auth';
import { ShutdownSignalService } from '../../common/lifecycle/shutdown-signal.service';
import { GetMyChildrenUseCase } from '../profile/application/get-my-children.use-case';
import { GetMyProfileUseCase } from '../profile/application/get-my-profile.use-case';
import { GetStudentSnapshotUseCase } from '../profile/application/get-student-snapshot.use-case';
import { GetStudyTargetUseCase } from '../profile/application/get-study-target.use-case';
import { ListCohortStudentIdsUseCase } from '../profile/application/list-cohort-student-ids.use-case';
import { ProfileFacade } from '../profile/application/profile.facade';
import { RequireLinkedChildUseCase } from '../profile/application/require-linked-child.use-case';
import { UpdateStudyTargetUseCase } from '../profile/application/update-study-target.use-case';
import { UpdateMyProfileUseCase } from '../profile/application/update-my-profile.use-case';
import { PROFILE_REPOSITORY } from '../profile/infrastructure/persistence/profile.repository';
import {
  InMemoryProfileRepository,
  makeParentUser,
  makeStudentUser,
} from '../profile/testing/in-memory-profile.repository';
import { BillingFacade } from '../billing/application/billing.facade';
import { FakeBillingFacade } from '../billing/testing/fake-billing.facade';
import { MediaFacade } from '../media/application/media.facade';
import { OBJECT_STORAGE } from '../media/infrastructure/object-storage';
import { InMemoryObjectStorage } from '../media/testing/in-memory-object-storage';
import { AiTutorFacade } from './application/ai-tutor.facade';
import { CreateConversationUseCase } from './application/create-conversation.use-case';
import { DeleteConversationUseCase } from './application/delete-conversation.use-case';
import { GetConversationUseCase } from './application/get-conversation.use-case';
import { GetDailyUsageUseCase } from './application/get-daily-usage.use-case';
import { GetProgressSignalsUseCase } from './application/get-progress-signals.use-case';
import { ListConversationsUseCase } from './application/list-conversations.use-case';
import { UpdateConversationUseCase } from './application/update-conversation.use-case';
import { SendMessageUseCase } from './application/send-message.use-case';
import { UploadAttachmentUseCase } from './application/upload-attachment.use-case';
import { AiTutorDomainError } from './domain/ai-tutor.errors';
import { LLM_PROVIDER } from './infrastructure/llm/llm.provider';
import { OCR_PROVIDER } from './infrastructure/ocr/ocr.provider';
import { CONVERSATION_REPOSITORY } from './infrastructure/persistence/conversation.repository';
import { InMemoryConversationRepository } from './testing/in-memory-conversation.repository';
import { FakeLlmProvider } from './testing/fake-llm.provider';
import { FakeOcrProvider } from './testing/fake-ocr.provider';
import { AiTutorController } from './ai-tutor.controller';
import { registerMultipart } from '../../common/http/register-multipart';
import { MAX_HOMEWORK_IMAGE_BYTES } from '../media/domain/file-rules';
import { MAX_KNOWLEDGE_FILE_BYTES } from '../knowledge/domain/file-rules';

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

const STUDENT_HEADER = 'Bearer 11111111-1111-1111-1111-111111111111:student';
const PARENT_HEADER = 'Bearer 22222222-2222-2222-2222-222222222222:parent';

describe('AiTutorController (http)', () => {
  let app: NestFastifyApplication;
  let llm: FakeLlmProvider;
  let shutdown: ShutdownSignalService;

  beforeEach(async () => {
    const profiles = new InMemoryProfileRepository();
    profiles.seed(
      makeStudentUser({
        status: 'active',
        student: {
          grade: 9,
          track: null,
          subjects: ['math'],
          inviteCode: 'NOVIS-9A2K',
          schoolName: null,
          birthYear: null,
          profileCompletedAt: new Date(),
        },
      }),
    );
    profiles.seed(makeParentUser({ status: 'active' }));

    llm = new FakeLlmProvider();
    llm.replies = ['یک قدم کوچک بردار: مجهول چیست؟'];
    shutdown = new ShutdownSignalService();

    const moduleRef = await Test.createTestingModule({
      controllers: [AiTutorController],
      providers: [
        {
          provide: CONVERSATION_REPOSITORY,
          useClass: InMemoryConversationRepository,
        },
        { provide: LLM_PROVIDER, useValue: llm },
        { provide: OCR_PROVIDER, useClass: FakeOcrProvider },
        { provide: OBJECT_STORAGE, useClass: InMemoryObjectStorage },
        MediaFacade,
        { provide: PROFILE_REPOSITORY, useValue: profiles },
        GetMyProfileUseCase,
        UpdateMyProfileUseCase,
        GetMyChildrenUseCase,
        GetStudentSnapshotUseCase,
        ListCohortStudentIdsUseCase,
        RequireLinkedChildUseCase,
        GetStudyTargetUseCase,
        UpdateStudyTargetUseCase,
        ProfileFacade,
        { provide: BillingFacade, useValue: new FakeBillingFacade() },
        { provide: ShutdownSignalService, useValue: shutdown },
        ListConversationsUseCase,
        UpdateConversationUseCase,
        GetConversationUseCase,
        GetDailyUsageUseCase,
        GetProgressSignalsUseCase,
        CreateConversationUseCase,
        SendMessageUseCase,
        DeleteConversationUseCase,
        UploadAttachmentUseCase,
        AiTutorFacade,
      ],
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
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
    await registerMultipart(app);
    await app.getHttpAdapter().getInstance().ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /conversations requires auth', async () => {
    const response = await app.inject({ method: 'GET', url: '/conversations' });
    expect(response.statusCode).toBe(401);
  });

  it('forbids parents from listing conversations', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/conversations',
      headers: { authorization: PARENT_HEADER },
    });
    expect(response.statusCode).toBe(403);
    expect(JSON.parse(response.payload)).toMatchObject({ code: 'FORBIDDEN' });
  });

  it('creates, lists, loads, replies, and deletes a conversation', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/conversations',
      headers: { authorization: STUDENT_HEADER },
      payload: { subject: 'math', firstMessage: 'معادله درجه دو؟' },
    });
    expect(created.statusCode).toBe(201);
    const body = JSON.parse(created.payload) as {
      id: string;
      userId: string;
      messages: Array<{ content: string }>;
    };
    expect(body.userId).toBe('11111111-1111-1111-1111-111111111111');
    expect(body.messages).toHaveLength(3);
    expect(body.messages[2].content).toContain('مجهول');

    const list = await app.inject({
      method: 'GET',
      url: '/conversations',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(list.statusCode).toBe(200);
    expect(JSON.parse(list.payload)).toHaveLength(1);

    const quota = await app.inject({
      method: 'GET',
      url: '/conversations/quota',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(JSON.parse(quota.payload)).toMatchObject({
      used: 1,
      limit: 10,
      planCode: 'free',
    });

    const loaded = await app.inject({
      method: 'GET',
      url: `/conversations/${body.id}`,
      headers: { authorization: STUDENT_HEADER },
    });
    expect(loaded.statusCode).toBe(200);

    llm.replies = ['حدس خودت را بگو.'];
    const sent = await app.inject({
      method: 'POST',
      url: `/conversations/${body.id}/messages`,
      headers: { authorization: STUDENT_HEADER },
      payload: { content: 'x همان مجهول است' },
    });
    expect(sent.statusCode).toBe(200);
    const sentBody = JSON.parse(sent.payload) as {
      messages: unknown[];
    };
    expect(sentBody.messages).toHaveLength(5);

    const removed = await app.inject({
      method: 'DELETE',
      url: `/conversations/${body.id}`,
      headers: { authorization: STUDENT_HEADER },
    });
    expect(removed.statusCode).toBe(204);
  });

  it('returns 400 for an invalid subject', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/conversations',
      headers: { authorization: STUDENT_HEADER },
      payload: { subject: 'not-a-subject' },
    });
    expect(response.statusCode).toBe(400);
  });

  it('returns 503 when the LLM is unavailable', async () => {
    llm.failWith = new AiTutorDomainError(
      'LLM_UNAVAILABLE',
      'سرویس معلم هوشمند پیکربندی نشده است. لطفاً بعداً تلاش کنید.',
    );

    const response = await app.inject({
      method: 'POST',
      url: '/conversations',
      headers: { authorization: STUDENT_HEADER },
      payload: { subject: 'math', firstMessage: 'کمک' },
    });
    expect(response.statusCode).toBe(503);
    expect(JSON.parse(response.payload)).toMatchObject({
      code: 'LLM_UNAVAILABLE',
    });
  });

  it('uploads a homework jpeg and streams a reply', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/conversations',
      headers: { authorization: STUDENT_HEADER },
      payload: { subject: 'math' },
    });
    const conversation = JSON.parse(created.payload) as { id: string };
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
    const boundary = '----testboundary';
    const payload = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="hw.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`,
      ),
      jpeg,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const uploaded = await app.inject({
      method: 'POST',
      url: `/conversations/${conversation.id}/attachments`,
      headers: {
        authorization: STUDENT_HEADER,
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload,
    });
    expect(uploaded.statusCode).toBe(201);
    const attachment = JSON.parse(uploaded.payload) as {
      id: string;
      signedUrl: string;
    };
    expect(attachment.signedUrl).toContain('memory://');

    llm.replies = ['اول دو طرف را نگاه کن.'];
    const streamed = await app.inject({
      method: 'POST',
      url: `/conversations/${conversation.id}/messages`,
      headers: {
        authorization: STUDENT_HEADER,
        accept: 'text/event-stream',
      },
      payload: {
        content: 'این عکس',
        attachmentIds: [attachment.id],
      },
    });
    expect(streamed.statusCode).toBe(200);
    expect(String(streamed.headers['content-type'])).toContain(
      'text/event-stream',
    );
    expect(streamed.payload).toContain('event: token');
    expect(streamed.payload).toContain('event: done');
    expect(streamed.payload).toContain('اول دو طرف');
  });

  // #25: the process shutdown signal aborts an in-flight SSE stream the
  // same way a client disconnect does — partial tokens persist, no error
  // event is written to the closing reply.
  it('aborts an in-flight stream on shutdown and keeps the partial reply', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/conversations',
      headers: { authorization: STUDENT_HEADER },
      payload: { subject: 'math' },
    });
    const conversation = JSON.parse(created.payload) as { id: string };

    llm.chunks = ['سلام ', 'دانش‌آموز'];
    llm.afterFirstChunk = () => {
      shutdown.beforeApplicationShutdown(ShutdownSignal.SIGTERM);
    };

    const streamed = await app.inject({
      method: 'POST',
      url: `/conversations/${conversation.id}/messages`,
      headers: {
        authorization: STUDENT_HEADER,
        accept: 'text/event-stream',
      },
      payload: { content: 'ادامه بده' },
    });
    expect(streamed.statusCode).toBe(200);
    expect(streamed.payload).toContain('سلام ');
    expect(streamed.payload).not.toContain('دانش‌آموز');
    expect(streamed.payload).not.toContain('event: error');
    expect(streamed.payload).toContain('event: done');

    const loaded = await app.inject({
      method: 'GET',
      url: `/conversations/${conversation.id}`,
      headers: { authorization: STUDENT_HEADER },
    });
    const messages = (
      JSON.parse(loaded.payload) as {
        messages: Array<{ content: string }>;
      }
    ).messages;
    expect(messages.at(-1)?.content).toBe('سلام ');
  });

  it('exposes async OCR status for the owner only', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/conversations',
      headers: { authorization: STUDENT_HEADER },
      payload: { subject: 'math' },
    });
    const conversation = JSON.parse(created.payload) as { id: string };
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
    const boundary = '----ocrstatus';
    const payload = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="hw.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`,
      ),
      jpeg,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const uploaded = await app.inject({
      method: 'POST',
      url: `/conversations/${conversation.id}/attachments`,
      headers: {
        authorization: STUDENT_HEADER,
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload,
    });
    expect(uploaded.statusCode).toBe(201);
    const attachment = JSON.parse(uploaded.payload) as {
      id: string;
      ocrStatus: string;
    };
    expect(attachment.ocrStatus).toBe('pending');

    const status = await app.inject({
      method: 'GET',
      url: `/conversations/${conversation.id}/attachments/${attachment.id}/ocr-status`,
      headers: { authorization: STUDENT_HEADER },
    });
    expect(status.statusCode).toBe(200);
    expect(JSON.parse(status.payload)).toMatchObject({
      attachmentId: attachment.id,
      conversationId: conversation.id,
      status: 'pending',
      attempts: 0,
      errorCode: null,
    });

    const other = await app.inject({
      method: 'GET',
      url: `/conversations/${conversation.id}/attachments/${attachment.id}/ocr-status`,
      headers: {
        authorization: 'Bearer 44444444-4444-4444-4444-444444444444:student',
      },
    });
    expect(other.statusCode).toBe(404);

    const parent = await app.inject({
      method: 'GET',
      url: `/conversations/${conversation.id}/attachments/${attachment.id}/ocr-status`,
      headers: { authorization: PARENT_HEADER },
    });
    expect(parent.statusCode).toBe(403);
  });

  it('rejects a non-image homework upload', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/conversations',
      headers: { authorization: STUDENT_HEADER },
      payload: { subject: 'math' },
    });
    const conversation = JSON.parse(created.payload) as { id: string };
    const gif = Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
    const boundary = '----badfile';
    const payload = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="hw.gif"\r\nContent-Type: image/gif\r\n\r\n`,
      ),
      gif,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const uploaded = await app.inject({
      method: 'POST',
      url: `/conversations/${conversation.id}/attachments`,
      headers: {
        authorization: STUDENT_HEADER,
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload,
    });
    expect(uploaded.statusCode).toBe(400);
    expect(JSON.parse(uploaded.payload)).toMatchObject({ code: 'VALIDATION' });
  });

  // #27: raising the global multipart cap to the 20MB knowledge limit must
  // not relax the 5MB homework cap (enforced in the media domain layer and
  // by the controller's truncated check above the global cap).
  it.each([
    ['larger than 5MB', MAX_HOMEWORK_IMAGE_BYTES + 1],
    ['larger than the 20MB global cap', MAX_KNOWLEDGE_FILE_BYTES + 1],
  ])(
    'rejects a homework photo %s with a validation error',
    async (_label, size) => {
      const created = await app.inject({
        method: 'POST',
        url: '/conversations',
        headers: { authorization: STUDENT_HEADER },
        payload: { subject: 'math' },
      });
      const conversation = JSON.parse(created.payload) as { id: string };
      const jpeg = Buffer.alloc(size, 0x61);
      jpeg[0] = 0xff;
      jpeg[1] = 0xd8;
      jpeg[2] = 0xff;
      const boundary = '----bigfile';
      const payload = Buffer.concat([
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="hw.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`,
        ),
        jpeg,
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);

      const uploaded = await app.inject({
        method: 'POST',
        url: `/conversations/${conversation.id}/attachments`,
        headers: {
          authorization: STUDENT_HEADER,
          'content-type': `multipart/form-data; boundary=${boundary}`,
        },
        payload,
      });
      expect(uploaded.statusCode).toBe(400);
      expect(JSON.parse(uploaded.payload)).toMatchObject({
        code: 'VALIDATION',
      });
      expect(uploaded.payload).toContain('۵ مگابایت');
    },
  );

  it('forbids a parent from uploading a homework photo', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/conversations',
      headers: { authorization: STUDENT_HEADER },
      payload: { subject: 'math' },
    });
    const conversation = JSON.parse(created.payload) as { id: string };
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
    const boundary = '----parentfile';
    const payload = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="hw.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`,
      ),
      jpeg,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const uploaded = await app.inject({
      method: 'POST',
      url: `/conversations/${conversation.id}/attachments`,
      headers: {
        authorization: PARENT_HEADER,
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload,
    });
    expect(uploaded.statusCode).toBe(403);
  });

  // #118: the PATCH body is JSON, so `archived` must be a real boolean.
  // Under the global ValidationPipe's implicit conversion, a plain
  // @IsBoolean() would coerce the strings "true"/"false" (with "false"
  // becoming true), so the DTO must keep the raw value for validation.
  it('archives and unarchives a conversation with a JSON boolean body', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/conversations',
      headers: { authorization: STUDENT_HEADER },
      payload: { subject: 'math' },
    });
    const conversation = JSON.parse(created.payload) as { id: string };

    const archived = await app.inject({
      method: 'PATCH',
      url: `/conversations/${conversation.id}`,
      headers: { authorization: STUDENT_HEADER },
      payload: { archived: true },
    });
    expect(archived.statusCode).toBe(200);
    expect((JSON.parse(archived.payload) as { id: string }).id).toBe(
      conversation.id,
    );

    const active = await app.inject({
      method: 'GET',
      url: '/conversations',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(JSON.parse(active.payload)).toHaveLength(0);

    const archivedList = await app.inject({
      method: 'GET',
      url: '/conversations?archived=true',
      headers: { authorization: STUDENT_HEADER },
    });
    const archivedItems = (
      JSON.parse(archivedList.payload) as {
        items: Array<{ id: string; archivedAt: string | null }>;
      }
    ).items;
    expect(archivedItems).toHaveLength(1);
    expect(archivedItems[0].id).toBe(conversation.id);
    expect(archivedItems[0].archivedAt).not.toBeNull();

    const unarchived = await app.inject({
      method: 'PATCH',
      url: `/conversations/${conversation.id}`,
      headers: { authorization: STUDENT_HEADER },
      payload: { archived: false },
    });
    expect(unarchived.statusCode).toBe(200);

    const activeAgain = await app.inject({
      method: 'GET',
      url: '/conversations',
      headers: { authorization: STUDENT_HEADER },
    });
    const activeItems = JSON.parse(activeAgain.payload) as Array<{
      id: string;
      archivedAt: string | null;
    }>;
    expect(activeItems).toHaveLength(1);
    expect(activeItems[0].archivedAt).toBeNull();
  });

  it.each(['true', 'false', '1', '0'])(
    'rejects the boolean-string %s for archived in the PATCH body',
    async (raw) => {
      const created = await app.inject({
        method: 'POST',
        url: '/conversations',
        headers: { authorization: STUDENT_HEADER },
        payload: { subject: 'math' },
      });
      const conversation = JSON.parse(created.payload) as { id: string };

      const response = await app.inject({
        method: 'PATCH',
        url: `/conversations/${conversation.id}`,
        headers: { authorization: STUDENT_HEADER },
        payload: { archived: raw },
      });
      expect(response.statusCode).toBe(400);
    },
  );

  it('pages and searches conversations through the query contract', async () => {
    const older = await app.inject({
      method: 'POST',
      url: '/conversations',
      headers: { authorization: STUDENT_HEADER },
      payload: { subject: 'math', firstMessage: 'مشتق چیست؟' },
    });
    const olderId = (JSON.parse(older.payload) as { id: string }).id;
    await app.inject({
      method: 'POST',
      url: `/conversations/${olderId}/messages`,
      headers: { authorization: STUDENT_HEADER },
      payload: { content: 'یک سوال دیگر' },
    });
    await app.inject({
      method: 'POST',
      url: '/conversations',
      headers: { authorization: STUDENT_HEADER },
      payload: { subject: 'physics', firstMessage: 'معادله حرکت چیست؟' },
    });

    const response = await app.inject({
      method: 'GET',
      url: `/conversations?q=${encodeURIComponent('مشتق')}&page=1&pageSize=1`,
      headers: { authorization: STUDENT_HEADER },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.payload) as {
      items: Array<{ id: string }>;
      total: number;
      page: number;
      pageSize: number;
    };
    expect(body).toMatchObject({ total: 1, page: 1, pageSize: 1 });
    expect(body.items.map((item) => item.id)).toEqual([olderId]);
  });

  it('keeps the archived query filter as a boolean-string', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/conversations?archived=not-a-boolean',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(response.statusCode).toBe(400);
  });
});
