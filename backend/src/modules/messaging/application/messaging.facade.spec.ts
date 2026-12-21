/* eslint-disable @typescript-eslint/require-await */
import type { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../../common/auth';
import { SupportAccountResolver } from '../infrastructure/support-account';
import { InMemoryMessagingRepository } from '../testing/in-memory-messaging.repository';
import { DemoAutoresponder } from './demo-autoresponder';
import { MessagingFacade } from './messaging.facade';
import {
  GetOrCreateSupportThreadUseCase,
  ListMessagesUseCase,
  ListThreadsUseCase,
  MarkReadUseCase,
  MessagingUnreadUseCase,
  SendMessageUseCase,
  SimulateReplyUseCase,
} from './messaging.use-cases';

const student: AuthUser = {
  id: 'student-1',
  role: 'student',
  email: null,
  status: 'active',
};

function config(): ConfigService {
  const values: Record<string, unknown> = {
    'app.nodeEnv': 'test',
    'app.messaging.demoAutoreply': false,
    'app.messaging.supportUserId': '',
  };
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

function setup() {
  const repository = new InMemoryMessagingRepository();
  const support = {
    resolve: jest.fn(async () => 'support-1'),
  } as unknown as SupportAccountResolver;
  const profiles = {
    displayName: jest.fn(async (userId: string) => `name-${userId}`),
  };
  const responder = new DemoAutoresponder(repository, config());
  const list = new ListThreadsUseCase(
    repository,
    profiles as never,
    responder,
    support,
  );
  const facade = new MessagingFacade(
    new GetOrCreateSupportThreadUseCase(repository, support),
    list,
    new ListMessagesUseCase(repository, responder, support),
    new SendMessageUseCase(repository),
    new MarkReadUseCase(repository),
    new SimulateReplyUseCase(repository, support),
    new MessagingUnreadUseCase(repository),
  );
  return { repository, facade, list, profiles };
}

describe('MessagingFacade', () => {
  it('opens the support thread even when it is not the newest thread', async () => {
    const { repository, facade, list } = setup();
    repository.seed({
      id: 'thread-support',
      subject: 'پشتیبانی',
      createdByUserId: student.id,
      lastMessageAt: new Date('2026-01-01T09:00:00Z'),
      createdAt: new Date('2026-01-01T09:00:00Z'),
      participants: [
        {
          threadId: 'thread-support',
          userId: student.id,
          role: 'student',
          lastReadAt: null,
        },
        {
          threadId: 'thread-support',
          userId: 'support-1',
          role: 'support',
          lastReadAt: null,
        },
      ],
      messages: [
        {
          id: 'm-1',
          threadId: 'thread-support',
          senderId: 'support-1',
          content: 'سلام از پشتیبانی',
          createdAt: new Date('2026-01-01T09:00:00Z'),
        },
      ],
    });
    repository.seed({
      id: 'thread-newest',
      subject: 'گفتگوی دیگر',
      createdByUserId: student.id,
      lastMessageAt: new Date('2026-01-05T09:00:00Z'),
      createdAt: new Date('2026-01-02T09:00:00Z'),
      participants: [
        {
          threadId: 'thread-newest',
          userId: student.id,
          role: 'student',
          lastReadAt: null,
        },
        {
          threadId: 'thread-newest',
          userId: 'teacher-1',
          role: 'teacher',
          lastReadAt: null,
        },
      ],
      messages: [],
    });
    const listSpy = jest.spyOn(list, 'execute');

    const result = await facade.openSupportThread(student);

    expect(result.created).toBe(false);
    expect(result.thread.id).toBe('thread-support');
    expect(result.thread.preview).toBe('سلام از پشتیبانی');
    expect(listSpy).not.toHaveBeenCalled();
    // Same serialized shape as the list endpoint (dates as ISO strings).
    const listed = await list.execute(student);
    expect(result.thread).toEqual(
      listed.find((thread) => thread.id === 'thread-support'),
    );
  });

  it('reports a created thread with the summarized response shape', async () => {
    const { facade } = setup();

    const result = await facade.openSupportThread(student, 'موضوع');

    expect(result.created).toBe(true);
    expect(result.thread.id).toEqual(expect.any(String));
    expect(result.thread.subject).toBe('موضوع');
    expect(result.thread.lastMessageAt).toEqual(expect.any(String));
    expect(result.thread.preview.length).toBeGreaterThan(0);
  });
});
