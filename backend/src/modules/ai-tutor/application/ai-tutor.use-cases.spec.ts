import type { ConfigService } from '@nestjs/config';
import { z } from 'zod';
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
  makeParentUser,
  makeStudentUser,
} from '../../profile/testing/in-memory-profile.repository';
import type { AuthUser } from '../../../common/auth';
import { AgentRunner } from './agent/agent-runner';
import { CreateConversationUseCase } from './create-conversation.use-case';
import { DeleteConversationUseCase } from './delete-conversation.use-case';
import { GetConversationUseCase } from './get-conversation.use-case';
import { GetDailyUsageUseCase } from './get-daily-usage.use-case';
import { ListConversationsUseCase } from './list-conversations.use-case';
import { SendMessageUseCase } from './send-message.use-case';
import { tehranDayKey } from '../domain/quota-day';
import { InMemoryConversationRepository } from '../testing/in-memory-conversation.repository';
import {
  FakeLlmProvider,
  unavailableLlmError,
} from '../testing/fake-llm.provider';
import { FakeBillingFacade } from '../../billing/testing/fake-billing.facade';
import { MediaFacade } from '../../media/application/media.facade';
import { InMemoryObjectStorage } from '../../media/testing/in-memory-object-storage';
import { FREE_DAILY_QUESTION_LIMIT } from '../infrastructure/persistence/conversation.repository';
import { FakeOcrProvider } from '../testing/fake-ocr.provider';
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

function parentAuth(): AuthUser {
  return {
    id: '22222222-2222-2222-2222-222222222222',
    role: 'parent',
    email: 'parent@novis.app',
    status: 'active',
  };
}

describe('AI Tutor use cases', () => {
  let profiles: InMemoryProfileRepository;
  let profileFacade: ProfileFacade;
  let conversations: InMemoryConversationRepository;
  let llm: FakeLlmProvider;
  let createConversation: CreateConversationUseCase;
  let sendMessage: SendMessageUseCase;
  let listConversations: ListConversationsUseCase;
  let getConversation: GetConversationUseCase;
  let getDailyUsage: GetDailyUsageUseCase;
  let deleteConversation: DeleteConversationUseCase;
  let billing: FakeBillingFacade;
  let media: MediaFacade;
  let storage: InMemoryObjectStorage;
  let ocr: FakeOcrProvider;
  let uploadAttachment: UploadAttachmentUseCase;

  beforeEach(() => {
    profiles = new InMemoryProfileRepository();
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
    profiles.seed(
      makeStudentUser({
        id: OTHER_ID,
        email: 'other@novis.app',
        status: 'active',
      }),
    );

    conversations = new InMemoryConversationRepository();
    llm = new FakeLlmProvider();
    billing = new FakeBillingFacade();
    storage = new InMemoryObjectStorage();
    media = new MediaFacade(storage);
    ocr = new FakeOcrProvider();
    profileFacade = new ProfileFacade(
      new GetMyProfileUseCase(profiles),
      new UpdateMyProfileUseCase(profiles),
      new GetMyChildrenUseCase(profiles),
      new GetStudentSnapshotUseCase(profiles),
      new ListCohortStudentIdsUseCase(profiles),
      new RequireLinkedChildUseCase(profiles),
      new GetStudyTargetUseCase(profiles),
      new UpdateStudyTargetUseCase(profiles),
    );

    createConversation = new CreateConversationUseCase(
      conversations,
      llm,
      profileFacade,
      billing as never,
    );
    sendMessage = new SendMessageUseCase(
      conversations,
      llm,
      profileFacade,
      billing as never,
      media,
      ocr,
    );
    uploadAttachment = new UploadAttachmentUseCase(conversations, media);
    listConversations = new ListConversationsUseCase(conversations);
    getConversation = new GetConversationUseCase(conversations);
    getDailyUsage = new GetDailyUsageUseCase(conversations, billing as never);
    deleteConversation = new DeleteConversationUseCase(conversations);
  });

  it('creates a conversation with a welcome message and no LLM call', async () => {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'math',
    });

    expect(created.subject).toBe('math');
    expect(created.messages).toHaveLength(1);
    expect(created.messages[0].role).toBe('assistant');
    expect(created.messages[0].content).toContain('معلم هوشمند');
    expect(llm.calls).toHaveLength(0);
  });

  it('creates a conversation with the first question via the LLM', async () => {
    llm.replies = ['اول مجهول را مشخص کن.'];
    const created = await createConversation.execute(studentAuth(), {
      subject: 'math',
      firstMessage: 'معادله درجه دو رو چطور حل کنم؟',
    });

    expect(created.messages).toHaveLength(3);
    expect(created.messages[1].role).toBe('user');
    expect(created.messages[2].content).toBe('اول مجهول را مشخص کن.');
    expect(created.title).toContain('معادله');
    expect(llm.calls[0].messages[0].role).toBe('system');
    expect(llm.calls[0].messages[0].content).toContain('سقراطی');

    const usage = await getDailyUsage.execute(studentAuth());
    expect(usage.used).toBe(1);
    expect(usage.limit).toBe(FREE_DAILY_QUESTION_LIMIT);
    expect(usage.planCode).toBe('free');
    expect(usage.date).toBe(tehranDayKey());
  });

  it('rejects an empty send and does not call the LLM', async () => {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'science',
    });

    await expect(
      sendMessage.execute(studentAuth(), {
        conversationId: created.id,
        content: '   ',
      }),
    ).rejects.toMatchObject({ code: 'EMPTY' });
    expect(llm.calls).toHaveLength(0);
  });

  it('rejects a missing conversation', async () => {
    await expect(
      getConversation.execute(
        studentAuth(),
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      ),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('hides another student conversation', async () => {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'math',
    });

    await expect(
      getConversation.execute(studentAuth(OTHER_ID), created.id),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    await expect(
      sendMessage.execute(studentAuth(OTHER_ID), {
        conversationId: created.id,
        content: 'سلام',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('enforces the daily quota before calling the LLM', async () => {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'math',
    });
    conversations.seedUsage(STUDENT_ID, {
      date: tehranDayKey(),
      used: FREE_DAILY_QUESTION_LIMIT,
      limit: FREE_DAILY_QUESTION_LIMIT,
    });

    try {
      await sendMessage.execute(studentAuth(), {
        conversationId: created.id,
        content: 'یک سوال دیگر',
      });
      throw new Error('expected DAILY_LIMIT');
    } catch (error) {
      expect(error).toMatchObject({ code: 'DAILY_LIMIT' });
      expect(error).toBeInstanceOf(Error);
      if (error instanceof Error) {
        expect(error.message).toContain('ارتقا');
      }
    }
    expect(llm.calls).toHaveLength(0);
  });

  it('applies a higher plan limit the same day after upgrade', async () => {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'math',
    });
    conversations.seedUsage(STUDENT_ID, {
      date: tehranDayKey(),
      used: FREE_DAILY_QUESTION_LIMIT,
      limit: FREE_DAILY_QUESTION_LIMIT,
    });
    billing.dailyLimit = 50;
    billing.entitlement = {
      ...billing.entitlement,
      planCode: 'student_monthly',
      status: 'active',
      dailyQuestionLimit: 50,
    };
    llm.replies = ['یک قدم دیگر بردار.'];

    const replied = await sendMessage.execute(studentAuth(), {
      conversationId: created.id,
      content: 'ادامه بده',
    });
    expect(replied.messages.at(-1)?.content).toBe('یک قدم دیگر بردار.');
    const usage = await getDailyUsage.execute(studentAuth());
    expect(usage.used).toBe(FREE_DAILY_QUESTION_LIMIT + 1);
    expect(usage.limit).toBe(50);
    expect(usage.planCode).toBe('student_monthly');
  });

  it('does not invite upgrade when a paid plan hits its daily limit', async () => {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'math',
    });
    billing.dailyLimit = 50;
    billing.entitlement = {
      ...billing.entitlement,
      planCode: 'student_monthly',
      status: 'active',
      dailyQuestionLimit: 50,
    };
    conversations.seedUsage(STUDENT_ID, {
      date: tehranDayKey(),
      used: 50,
      limit: 50,
    });

    try {
      await sendMessage.execute(studentAuth(), {
        conversationId: created.id,
        content: 'یک سوال دیگر',
      });
      throw new Error('expected DAILY_LIMIT');
    } catch (error) {
      expect(error).toMatchObject({ code: 'DAILY_LIMIT' });
      expect(error).toBeInstanceOf(Error);
      if (error instanceof Error) {
        expect(error.message).toContain('فردا');
        expect(error.message).not.toContain('ارتقا');
      }
    }
  });

  it('surfaces LLM unavailability without consuming quota', async () => {
    llm.failWith = unavailableLlmError();

    await expect(
      createConversation.execute(studentAuth(), {
        subject: 'math',
        firstMessage: 'یک سوال',
      }),
    ).rejects.toMatchObject({ code: 'LLM_UNAVAILABLE' });

    const usage = await getDailyUsage.execute(studentAuth());
    expect(usage.used).toBe(0);
    expect(await listConversations.execute(studentAuth())).toHaveLength(0);
  });

  it('forbids parents', async () => {
    await expect(listConversations.execute(parentAuth())).rejects.toMatchObject(
      { code: 'FORBIDDEN' },
    );
  });

  it('deletes only the owner conversation', async () => {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'physics',
    });
    await deleteConversation.execute(studentAuth(), created.id);
    await expect(
      getConversation.execute(studentAuth(), created.id),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('injects OCR text into the same turn prompt', async () => {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'math',
    });
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);
    const uploaded = await uploadAttachment.execute(studentAuth(), {
      conversationId: created.id,
      bytes: jpeg,
      declaredMime: 'image/jpeg',
      sizeBytes: jpeg.byteLength,
    });

    llm.replies = ['اول دو طرف معادله را ببین.'];
    const replied = await sendMessage.execute(studentAuth(), {
      conversationId: created.id,
      content: 'این عکس تکلیف است',
      attachmentIds: [uploaded.id],
    });

    const userTurn = llm.calls[0].messages.find((item) => item.role === 'user');
    expect(userTurn?.content).toContain('متن تشخیص‌داده‌شده از عکس تکلیف');
    expect(userTurn?.content).toContain('معادله');
    expect(replied.messages.at(-2)?.attachments[0]?.ocrStatus).toBe('ok');
  });

  it('continues the conversation when OCR fails', async () => {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'math',
    });
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);
    const uploaded = await uploadAttachment.execute(studentAuth(), {
      conversationId: created.id,
      bytes: jpeg,
      declaredMime: 'image/jpeg',
      sizeBytes: jpeg.byteLength,
    });
    ocr.failWith = new Error('ocr down');
    llm.replies = ['صورت مسئله را با کلمات بگو.'];

    const events: string[] = [];
    await sendMessage.executeStream(
      studentAuth(),
      {
        conversationId: created.id,
        content: 'کمک',
        attachmentIds: [uploaded.id],
      },
      {
        emit: (event) => {
          events.push(event.event);
        },
      },
    );

    expect(events).toContain('ocr');
    expect(events).toContain('done');
    const userTurn = llm.calls[0].messages.find((item) => item.role === 'user');
    expect(userTurn?.content).toBe('کمک');
    expect(userTurn?.content).not.toContain('متن تشخیص‌داده‌شده');
  });

  it('consumes quota after the first token and keeps a partial reply on abort', async () => {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'math',
    });
    llm.chunks = ['سلام ', 'دانش‌آموز'];
    const abort = new AbortController();
    llm.afterFirstChunk = () => abort.abort();

    await sendMessage.executeStream(
      studentAuth(),
      { conversationId: created.id, content: 'ادامه بده' },
      {
        signal: abort.signal,
        emit: () => undefined,
      },
    );

    const loaded = await getConversation.execute(studentAuth(), created.id);
    expect(loaded.messages.at(-1)?.content).toBe('سلام ');
    const usage = await getDailyUsage.execute(studentAuth());
    expect(usage.used).toBe(1);
  });

  it('stops the agent path on abort and persists nothing (#231)', async () => {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'math',
    });
    const abort = new AbortController();
    const agentLlm = new FakeLlmProvider();
    agentLlm.queueTurn({
      toolCalls: [
        { id: '1', name: 'search_textbook', arguments: '{"query":"مشتق"}' },
        { id: '2', name: 'search_textbook', arguments: '{"query":"انتگرال"}' },
      ],
    });
    agentLlm.queueTurn({ content: 'پاسخ بعد از ابزار' });
    let toolRuns = 0;
    const agent = new AgentRunner(agentLlm, {
      get: () => undefined,
    } as unknown as ConfigService);
    const agentSend = new SendMessageUseCase(
      conversations,
      llm,
      profileFacade,
      billing as never,
      media,
      ocr,
      agent,
      [
        {
          name: 'search_textbook',
          description: 'search',
          schema: z.object({ query: z.string().min(3) }),
          run: () => {
            toolRuns += 1;
            abort.abort();
            return Promise.resolve({ content: 'منبع' });
          },
        },
      ],
    );
    const appendTurn = jest.spyOn(conversations, 'appendTurn');

    await agentSend.executeStream(
      studentAuth(),
      { conversationId: created.id, content: 'ادامه بده' },
      { signal: abort.signal, emit: () => undefined },
    );

    expect(toolRuns).toBe(1);
    expect(agentLlm.calls).toHaveLength(1);
    expect(llm.calls).toHaveLength(0);
    expect(appendTurn).not.toHaveBeenCalled();
    const usage = await getDailyUsage.execute(studentAuth());
    expect(usage.used).toBe(0);
  });

  it('does not consume quota when the LLM fails before the first token', async () => {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'math',
    });
    llm.failWith = unavailableLlmError();
    await expect(
      sendMessage.execute(studentAuth(), {
        conversationId: created.id,
        content: 'یک سوال',
      }),
    ).rejects.toMatchObject({ code: 'LLM_UNAVAILABLE' });
    const usage = await getDailyUsage.execute(studentAuth());
    expect(usage.used).toBe(0);
  });

  it('rejects attachment upload for a non-owner and for a non-image', async () => {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'math',
    });
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);

    await expect(
      uploadAttachment.execute(studentAuth(OTHER_ID), {
        conversationId: created.id,
        bytes: jpeg,
        declaredMime: 'image/jpeg',
        sizeBytes: jpeg.byteLength,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    await expect(
      uploadAttachment.execute(studentAuth(), {
        conversationId: created.id,
        bytes: Uint8Array.from([0x47, 0x49, 0x46]),
        declaredMime: 'image/gif',
        sizeBytes: 3,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('replaces a pending unlinked attachment and allows an empty caption', async () => {
    const created = await createConversation.execute(studentAuth(), {
      subject: 'math',
    });
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);
    const first = await uploadAttachment.execute(studentAuth(), {
      conversationId: created.id,
      bytes: jpeg,
      declaredMime: 'image/jpeg',
      sizeBytes: jpeg.byteLength,
    });
    const second = await uploadAttachment.execute(studentAuth(), {
      conversationId: created.id,
      bytes: jpeg,
      declaredMime: 'image/jpeg',
      sizeBytes: jpeg.byteLength,
    });
    expect(second.id).not.toBe(first.id);

    llm.replies = ['صورت مسئله را با صدای بلند بخوان.'];
    const replied = await sendMessage.execute(studentAuth(), {
      conversationId: created.id,
      content: '   ',
      attachmentIds: [second.id],
    });
    expect(replied.messages.at(-2)?.role).toBe('user');
    expect(replied.messages.at(-2)?.attachments).toHaveLength(1);
    expect(replied.messages.at(-2)?.attachments[0]?.id).toBe(second.id);

    await expect(
      sendMessage.execute(studentAuth(), {
        conversationId: created.id,
        content: 'دوباره همین عکس',
        attachmentIds: [second.id],
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('ListConversationsUseCase pagination (#121)', () => {
  let conversations: InMemoryConversationRepository;
  let listConversations: ListConversationsUseCase;

  beforeEach(() => {
    conversations = new InMemoryConversationRepository();
    listConversations = new ListConversationsUseCase(conversations);
  });

  function seed(input: {
    id: string;
    lastMessageAt: Date;
    contents: string[];
  }): void {
    conversations.seed({
      id: input.id,
      studentId: STUDENT_ID,
      subject: 'math',
      title: `عنوان ${input.id}`,
      archivedAt: null,
      createdAt: input.lastMessageAt,
      updatedAt: input.lastMessageAt,
      lastMessageAt: input.lastMessageAt,
      messages: input.contents.map((content, index) => ({
        id: `${input.id}-m${index}`,
        conversationId: input.id,
        role: index % 2 === 0 ? ('user' as const) : ('assistant' as const),
        content,
        createdAt: new Date(input.lastMessageAt.getTime() + index),
        attachments: [],
      })),
    });
  }

  it('pages summaries and clamps page/pageSize', async () => {
    seed({
      id: 'conv-1',
      lastMessageAt: new Date('2026-01-03T00:00:00Z'),
      contents: ['یک'],
    });
    seed({
      id: 'conv-2',
      lastMessageAt: new Date('2026-01-02T00:00:00Z'),
      contents: ['دو'],
    });
    seed({
      id: 'conv-3',
      lastMessageAt: new Date('2026-01-01T00:00:00Z'),
      contents: ['سه'],
    });

    const first = await listConversations.executePage(studentAuth(), {
      page: 1,
      pageSize: 2,
    });
    expect(first.total).toBe(3);
    expect(first.items.map((item) => item.id)).toEqual(['conv-1', 'conv-2']);

    const second = await listConversations.executePage(studentAuth(), {
      page: 2,
      pageSize: 2,
    });
    expect(second.items.map((item) => item.id)).toEqual(['conv-3']);

    const clamped = await listConversations.executePage(studentAuth(), {
      page: 0,
      pageSize: 999,
    });
    expect(clamped.page).toBe(1);
    expect(clamped.pageSize).toBe(50);
  });

  it('searches all conversations, not only the first page', async () => {
    seed({
      id: 'conv-old',
      lastMessageAt: new Date('2026-01-01T00:00:00Z'),
      contents: ['مشتق چیست'],
    });
    seed({
      id: 'conv-new',
      lastMessageAt: new Date('2026-01-02T00:00:00Z'),
      contents: ['معادله چیست'],
    });

    const result = await listConversations.executePage(studentAuth(), {
      q: 'مشتق',
      page: 1,
      pageSize: 1,
    });

    expect(result.total).toBe(1);
    expect(result.items.map((item) => item.id)).toEqual(['conv-old']);
  });
});
