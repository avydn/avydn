import { GetMyChildrenUseCase } from '../../profile/application/get-my-children.use-case';
import { GetMyProfileUseCase } from '../../profile/application/get-my-profile.use-case';
import { GetStudentSnapshotUseCase } from '../../profile/application/get-student-snapshot.use-case';
import { GetStudyTargetUseCase } from '../../profile/application/get-study-target.use-case';
import { ListCohortStudentIdsUseCase } from '../../profile/application/list-cohort-student-ids.use-case';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { RequireLinkedChildUseCase } from '../../profile/application/require-linked-child.use-case';
import { UpdateStudyTargetUseCase } from '../../profile/application/update-study-target.use-case';
import { UpdateMyProfileUseCase } from '../../profile/application/update-my-profile.use-case';
import {
  InMemoryProfileRepository,
  makeStudentUser,
} from '../../profile/testing/in-memory-profile.repository';
import type { AuthUser } from '../../../common/auth';
import { FakeBillingFacade } from '../../billing/testing/fake-billing.facade';
import { MAX_HOMEWORK_IMAGE_BYTES } from '../../media/domain/file-rules';
import { MediaFacade } from '../../media/application/media.facade';
import { InMemoryObjectStorage } from '../../media/testing/in-memory-object-storage';
import { FakeLlmProvider } from '../testing/fake-llm.provider';
import { FakeOcrProvider } from '../testing/fake-ocr.provider';
import { FakeOcrQueuePort } from '../testing/fake-ocr-queue';
import { InMemoryConversationRepository } from '../testing/in-memory-conversation.repository';
import { GoogleVisionOcrProvider } from '../infrastructure/ocr/google-vision.ocr.provider';
import { TesseractOcrProvider } from '../infrastructure/ocr/tesseract.ocr.provider';
import { createOcrProvider } from '../infrastructure/ocr/ocr-provider.factory';
import { CreateConversationUseCase } from './create-conversation.use-case';
import { OcrJobError, ProcessOcrJobUseCase } from './process-ocr-job.use-case';
import { SendMessageUseCase } from './send-message.use-case';
import { UploadAttachmentUseCase } from './upload-attachment.use-case';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const OTHER_ID = '44444444-4444-4444-4444-444444444444';

function studentAuth(id = STUDENT_ID): AuthUser {
  return {
    id,
    role: 'student',
    email: 'student@novis.app',
    status: 'active',
  };
}

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);

describe('async OCR queue (#7)', () => {
  let conversations: InMemoryConversationRepository;
  let llm: FakeLlmProvider;
  let ocr: FakeOcrProvider;
  let queue: FakeOcrQueuePort;
  let processOcr: ProcessOcrJobUseCase;
  let upload: UploadAttachmentUseCase;
  let send: SendMessageUseCase;
  let createConversation: CreateConversationUseCase;

  beforeEach(() => {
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
    const profileFacade = new ProfileFacade(
      new GetMyProfileUseCase(profiles),
      new UpdateMyProfileUseCase(profiles),
      new GetMyChildrenUseCase(profiles),
      new GetStudentSnapshotUseCase(profiles),
      new ListCohortStudentIdsUseCase(profiles),
      new RequireLinkedChildUseCase(profiles),
      new GetStudyTargetUseCase(profiles),
      new UpdateStudyTargetUseCase(profiles),
    );

    conversations = new InMemoryConversationRepository();
    llm = new FakeLlmProvider();
    const billing = new FakeBillingFacade();
    const media = new MediaFacade(new InMemoryObjectStorage());
    ocr = new FakeOcrProvider();
    processOcr = new ProcessOcrJobUseCase(conversations, ocr, media);
    queue = new FakeOcrQueuePort();
    queue.setHandler((data, attempt) => processOcr.execute(data, attempt));
    upload = new UploadAttachmentUseCase(conversations, media, queue);
    send = new SendMessageUseCase(
      conversations,
      llm,
      profileFacade,
      billing as never,
      media,
      ocr,
      undefined,
      undefined,
      undefined,
      queue,
    );
    createConversation = new CreateConversationUseCase(
      conversations,
      llm,
      profileFacade,
      billing as never,
    );
  });

  async function uploadJpeg() {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'math',
    });
    const uploaded = await upload.execute(studentAuth(), {
      conversationId: created.id,
      bytes: JPEG,
      declaredMime: 'image/jpeg',
      sizeBytes: JPEG.byteLength,
    });
    return { conversationId: created.id, uploaded };
  }

  it('enqueues an OCR job on upload and returns pending', async () => {
    const { conversationId, uploaded } = await uploadJpeg();

    expect(uploaded.ocrStatus).toBe('pending');
    expect(uploaded.ocrAttempts).toBe(0);
    expect(queue.enqueues).toHaveLength(1);
    expect(queue.enqueues[0]).toMatchObject({
      attachmentId: uploaded.id,
      conversationId,
      userId: STUDENT_ID,
    });

    const status = await upload.getOcrStatus(
      studentAuth(),
      conversationId,
      uploaded.id,
    );
    expect(status.status).toBe('pending');
    expect(status.jobId).toBe(uploaded.id);
    expect(ocr.calls).toHaveLength(0);
  });

  it('processes the job to ok and the send injects the OCR text', async () => {
    const { conversationId, uploaded } = await uploadJpeg();
    await queue.flush();

    const row = conversations.attachments.get(uploaded.id);
    expect(row?.ocrStatus).toBe('ok');
    expect(row?.ocrAttempts).toBe(1);
    expect(row?.ocrText).toContain('معادله');
    expect(row?.ocrFinishedAt).toBeInstanceOf(Date);

    llm.replies = ['اول دو طرف را ببین.'];
    const replied = await send.execute(studentAuth(), {
      conversationId,
      content: 'این عکس تکلیف است',
      attachmentIds: [uploaded.id],
    });
    expect(replied.messages.at(-2)?.attachments[0]?.ocrStatus).toBe('ok');
    const userTurn = llm.calls[0].messages.find((item) => item.role === 'user');
    expect(userTurn?.content).toContain('متن تشخیص‌داده‌شده از عکس تکلیف');
    expect(ocr.calls).toHaveLength(1);
  });

  it('send while pending emits pending, continues without OCR, and dedupes the job', async () => {
    const { conversationId, uploaded } = await uploadJpeg();
    llm.replies = ['صورت مسئله را با کلمات بگو.'];

    const events: string[] = [];
    await send.executeStream(
      studentAuth(),
      {
        conversationId,
        content: 'کمک',
        attachmentIds: [uploaded.id],
      },
      {
        emit: (event) => {
          if (event.event === 'ocr') events.push(event.data.status);
          if (event.event === 'done') events.push('done');
        },
      },
    );

    expect(events).toContain('pending');
    expect(events).toContain('done');
    expect(queue.enqueues).toHaveLength(1);
    const userTurn = llm.calls[0].messages.find((item) => item.role === 'user');
    expect(userTurn?.content).toBe('کمک');
    expect(userTurn?.content).not.toContain('متن تشخیص‌داده‌شده');
  });

  it('retries through processing and lands in failed with a sanitized code', async () => {
    const { conversationId, uploaded } = await uploadJpeg();
    ocr.failWith = new Error('provider exploded with secret internals');
    const data = {
      attachmentId: uploaded.id,
      conversationId,
      userId: STUDENT_ID,
    };

    await expect(
      processOcr.execute(data, { number: 1, maxAttempts: 3 }),
    ).rejects.toMatchObject({ code: 'OCR_FAILED' });
    let row = conversations.attachments.get(uploaded.id);
    expect(row?.ocrStatus).toBe('processing');
    expect(row?.ocrAttempts).toBe(1);
    expect(row?.ocrErrorCode).toBe('OCR_FAILED');
    expect(row?.ocrFinishedAt).toBeNull();

    await expect(
      processOcr.execute(data, { number: 3, maxAttempts: 3 }),
    ).rejects.toBeInstanceOf(OcrJobError);
    row = conversations.attachments.get(uploaded.id);
    expect(row?.ocrStatus).toBe('failed');
    expect(row?.ocrAttempts).toBe(3);
    expect(row?.ocrFinishedAt).toBeInstanceOf(Date);
  });

  it('flush mirrors queue retries up to the attempt budget', async () => {
    const { uploaded } = await uploadJpeg();
    ocr.failWith = new Error('ocr down');
    await queue.flush();

    expect(ocr.calls).toHaveLength(3);
    const row = conversations.attachments.get(uploaded.id);
    expect(row?.ocrStatus).toBe('failed');
    expect(row?.ocrAttempts).toBe(3);
  });

  it('marks empty OCR output as OCR_EMPTY on the last attempt', async () => {
    const { conversationId, uploaded } = await uploadJpeg();
    ocr.text = '   ';
    await expect(
      processOcr.execute(
        { attachmentId: uploaded.id, conversationId, userId: STUDENT_ID },
        { number: 3, maxAttempts: 3 },
      ),
    ).rejects.toMatchObject({ code: 'OCR_EMPTY' });
    const row = conversations.attachments.get(uploaded.id);
    expect(row?.ocrStatus).toBe('failed');
    expect(row?.ocrErrorCode).toBe('OCR_EMPTY');
  });

  it('is idempotent: redelivery after ok does not re-run OCR', async () => {
    const { conversationId, uploaded } = await uploadJpeg();
    await queue.flush();
    expect(ocr.calls).toHaveLength(1);

    const result = await processOcr.execute(
      { attachmentId: uploaded.id, conversationId, userId: STUDENT_ID },
      { number: 1, maxAttempts: 3 },
    );
    expect(result.status).toBe('ok');
    expect(ocr.calls).toHaveLength(1);
  });

  it('fails oversize attachments without calling the provider', async () => {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'math',
    });
    const row = await conversations.createAttachment({
      id: '99999999-9999-9999-9999-999999999999',
      conversationId: created.id,
      objectKey: 'homework/big.jpg',
      mime: 'image/jpeg',
      sizeBytes: MAX_HOMEWORK_IMAGE_BYTES + 1,
    });

    const result = await processOcr.execute(
      {
        attachmentId: row.id,
        conversationId: created.id,
        userId: STUDENT_ID,
      },
      { number: 1, maxAttempts: 3 },
    );
    expect(result.status).toBe('failed');
    expect(ocr.calls).toHaveLength(0);
    const stored = conversations.attachments.get(row.id);
    expect(stored?.ocrStatus).toBe('failed');
    expect(stored?.ocrErrorCode).toBe('OCR_TOO_LARGE');
  });

  it('keeps the upload pending when the queue is unavailable, then send re-enqueues', async () => {
    queue.failEnqueue = new Error('redis down');
    const { conversationId, uploaded } = await uploadJpeg();
    expect(uploaded.ocrStatus).toBe('pending');
    expect(queue.enqueues).toHaveLength(0);

    const status = await upload.getOcrStatus(
      studentAuth(),
      conversationId,
      uploaded.id,
    );
    expect(status.jobId).toBeNull();

    queue.failEnqueue = null;
    llm.replies = ['ادامه بده.'];
    await send.execute(studentAuth(), {
      conversationId,
      content: 'کمک',
      attachmentIds: [uploaded.id],
    });
    expect(queue.enqueues).toHaveLength(1);
  });

  it('hides OCR status from other students and wrong conversations', async () => {
    const { conversationId, uploaded } = await uploadJpeg();
    await expect(
      upload.getOcrStatus(studentAuth(OTHER_ID), conversationId, uploaded.id),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      upload.getOcrStatus(
        studentAuth(),
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        uploaded.id,
      ),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('OCR provider selection', () => {
  function config(values: Record<string, string>) {
    return { get: (key: string) => values[key] } as never;
  }

  it('uses fake in test env and when OCR_PROVIDER=fake', () => {
    expect(
      createOcrProvider(
        config({ 'app.nodeEnv': 'test', 'app.ocr.provider': 'tesseract' }),
      ),
    ).toBeInstanceOf(FakeOcrProvider);
    expect(
      createOcrProvider(
        config({ 'app.nodeEnv': 'development', 'app.ocr.provider': 'fake' }),
      ),
    ).toBeInstanceOf(FakeOcrProvider);
  });

  it('uses tesseract by default and google-vision only with a key', () => {
    expect(
      createOcrProvider(
        config({
          'app.nodeEnv': 'production',
          'app.ocr.provider': 'tesseract',
        }),
      ),
    ).toBeInstanceOf(TesseractOcrProvider);
    expect(
      createOcrProvider(
        config({
          'app.nodeEnv': 'production',
          'app.ocr.provider': 'google-vision',
          'app.ocr.googleVisionApiKey': '',
        }),
      ),
    ).toBeInstanceOf(TesseractOcrProvider);
    expect(
      createOcrProvider(
        config({
          'app.nodeEnv': 'production',
          'app.ocr.provider': 'google-vision',
          'app.ocr.googleVisionApiKey': 'secret-key',
        }),
      ),
    ).toBeInstanceOf(GoogleVisionOcrProvider);
  });
});
