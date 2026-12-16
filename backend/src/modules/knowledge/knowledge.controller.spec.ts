import {
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AuthGuard, AUTH_USER_KEY, type AuthUser } from '../../common/auth';
import { registerMultipart } from '../../common/http/register-multipart';
import { MAX_HOMEWORK_IMAGE_BYTES } from '../media/domain/file-rules';
import { KnowledgeController } from './knowledge.controller';
import { KnowledgeFacade } from './application/knowledge.facade';
import { IngestKnowledgeDocumentUseCase } from './application/ingest-document.use-case';
import {
  DeleteKnowledgeDocumentUseCase,
  GetKnowledgeDocumentUseCase,
  ListKnowledgeUseCase,
  ReindexKnowledgeDocumentUseCase,
} from './application/manage-knowledge.use-cases';
import { SearchKnowledgeUseCase } from './application/search-knowledge.use-case';
import { MAX_KNOWLEDGE_FILE_BYTES } from './domain/file-rules';
import { EMBEDDING_PROVIDER } from './infrastructure/embedding/embedding.provider';
import { KNOWLEDGE_REPOSITORY } from './infrastructure/persistence/knowledge.repository';
import { FakeEmbeddingProvider } from './testing/fake-embedding.provider';
import { InMemoryKnowledgeRepository } from './testing/in-memory-knowledge.repository';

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

const ADMIN_HEADER =
  'Bearer 33333333-3333-3333-3333-333333333333:platform_admin';

function multipartPayload(fileBytes: Buffer): {
  boundary: string;
  body: Buffer;
} {
  const boundary = '----knowledge-test-boundary';
  const head = Buffer.from(
    [
      `--${boundary}\r\nContent-Disposition: form-data; name="title"\r\n\r\nسند آزمایشی\r\n`,
      `--${boundary}\r\nContent-Disposition: form-data; name="subject"\r\n\r\nmath\r\n`,
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="doc.txt"\r\nContent-Type: text/plain\r\n\r\n`,
    ].join(''),
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return { boundary, body: Buffer.concat([head, fileBytes, tail]) };
}

describe('KnowledgeController upload (#27)', () => {
  let app: NestFastifyApplication;
  let facade: KnowledgeFacade;

  beforeEach(async () => {
    const config = {
      get: (key: string) =>
        ({
          'app.rag.enabled': true,
          'app.rag.topK': 5,
          'app.rag.minScore': 0.5,
          'app.rag.embeddingDimensions': 64,
          'app.rag.embeddingBaseUrl': 'https://example.test/v1',
          'app.rag.embeddingModel': 'fake',
          'app.llm.timeoutMs': 1000,
        })[key],
    } as unknown as ConfigService;

    const moduleRef = await Test.createTestingModule({
      controllers: [KnowledgeController],
      providers: [
        {
          provide: KNOWLEDGE_REPOSITORY,
          useClass: InMemoryKnowledgeRepository,
        },
        {
          provide: EMBEDDING_PROVIDER,
          useValue: new FakeEmbeddingProvider(64),
        },
        { provide: ConfigService, useValue: config },
        IngestKnowledgeDocumentUseCase,
        SearchKnowledgeUseCase,
        ListKnowledgeUseCase,
        GetKnowledgeDocumentUseCase,
        DeleteKnowledgeDocumentUseCase,
        ReindexKnowledgeDocumentUseCase,
        KnowledgeFacade,
      ],
    })
      .overrideGuard(AuthGuard)
      .useClass(TestAuthGuard)
      .compile();

    facade = moduleRef.get(KnowledgeFacade);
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

  it('ingests a file larger than the old 5MB global cap (up to 20MB)', async () => {
    // One very long word keeps chunking/embedding cheap while the byte
    // length alone proves the multipart layer no longer cuts at 5MB.
    const bytes = Buffer.alloc(MAX_HOMEWORK_IMAGE_BYTES + 1024, 0x61);
    const { boundary, body } = multipartPayload(bytes);

    const uploaded = await app.inject({
      method: 'POST',
      url: '/knowledge/documents',
      headers: {
        authorization: ADMIN_HEADER,
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload: body,
    });
    expect(uploaded.statusCode).toBe(201);
    const document = JSON.parse(uploaded.payload) as { id: string };

    await facade.waitForIdle();
    const loaded = await app.inject({
      method: 'GET',
      url: `/knowledge/documents/${document.id}`,
      headers: { authorization: ADMIN_HEADER },
    });
    expect(loaded.statusCode).toBe(200);
    expect(JSON.parse(loaded.payload)).toMatchObject({
      status: 'ready',
      subject: 'math',
    });
  });

  it('rejects a file larger than 20MB with 400 and creates no document', async () => {
    const bytes = Buffer.alloc(MAX_KNOWLEDGE_FILE_BYTES + 1024, 0x61);
    const { boundary, body } = multipartPayload(bytes);

    const uploaded = await app.inject({
      method: 'POST',
      url: '/knowledge/documents',
      headers: {
        authorization: ADMIN_HEADER,
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload: body,
    });
    expect(uploaded.statusCode).toBe(400);
    expect(JSON.parse(uploaded.payload)).toMatchObject({
      code: 'VALIDATION',
    });
    expect(uploaded.payload).toContain('۲۰ مگابایت');

    const listed = await app.inject({
      method: 'GET',
      url: '/knowledge/documents',
      headers: { authorization: ADMIN_HEADER },
    });
    expect(listed.statusCode).toBe(200);
    expect(JSON.parse(listed.payload)).toMatchObject({ total: 0 });
  });

  it('still ingests a small text file', async () => {
    const { boundary, body } = multipartPayload(
      Buffer.from('مشتق تابع یعنی نرخ تغییرات آن. '.repeat(20), 'utf8'),
    );
    const uploaded = await app.inject({
      method: 'POST',
      url: '/knowledge/documents',
      headers: {
        authorization: ADMIN_HEADER,
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload: body,
    });
    expect(uploaded.statusCode).toBe(201);
    const document = JSON.parse(uploaded.payload) as { id: string };
    await facade.waitForIdle();
    const loaded = await app.inject({
      method: 'GET',
      url: `/knowledge/documents/${document.id}`,
      headers: { authorization: ADMIN_HEADER },
    });
    expect(JSON.parse(loaded.payload)).toMatchObject({ status: 'ready' });
  });
});
