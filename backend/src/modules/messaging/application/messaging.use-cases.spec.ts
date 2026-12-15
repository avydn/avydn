/* eslint-disable @typescript-eslint/require-await */
import type { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../../common/auth';
import { InMemoryMessagingRepository } from '../testing/in-memory-messaging.repository';
import { SupportAccountResolver } from '../infrastructure/support-account';
import { DemoAutoresponder } from './demo-autoresponder';
import {
  GetOrCreateSupportThreadUseCase,
  ListThreadsUseCase,
  MarkReadUseCase,
  SendMessageUseCase,
  SimulateReplyUseCase,
} from './messaging.use-cases';

const student: AuthUser = {
  id: 'student-1',
  role: 'student',
  email: null,
  status: 'active',
};

function config(overrides: Record<string, unknown> = {}): ConfigService {
  const values: Record<string, unknown> = {
    'app.nodeEnv': 'test',
    'app.messaging.demoAutoreply': true,
    'app.messaging.supportUserId': '',
    ...overrides,
  };
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

function setup(overrides: Record<string, unknown> = {}) {
  const repository = new InMemoryMessagingRepository();
  const support = {
    resolve: jest.fn(async () => 'support-1'),
  } as unknown as SupportAccountResolver;
  const responder = new DemoAutoresponder(repository, config(overrides));
  const profiles = {
    displayName: jest.fn(async () => 'نام کاربری'),
  };
  return {
    repository,
    support,
    responder,
    profiles,
    open: new GetOrCreateSupportThreadUseCase(repository, support),
    list: new ListThreadsUseCase(
      repository,
      profiles as never,
      responder,
      support,
    ),
    send: new SendMessageUseCase(repository),
    read: new MarkReadUseCase(repository),
    simulate: new SimulateReplyUseCase(repository, support),
  };
}

describe('messaging use cases', () => {
  it('creates one support thread with a welcome message', async () => {
    const { open, repository } = setup();
    const first = await open.execute(student);
    const second = await open.execute(student);
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.thread.id).toBe(first.thread.id);
    expect(second.thread.messages).toHaveLength(1);
    expect(await repository.listForUser(student.id)).toHaveLength(1);
  });

  it('sends, marks read and clears unread', async () => {
    const { open, send, read, list, simulate } = setup();
    const { thread } = await open.execute(student);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await send.execute(student, thread.id, '  سوالی دارم  ');
    await simulate.execute(student, thread.id, 'پاسخ پشتیبانی');
    const before = await list.execute(student);
    expect(before[0]?.unreadCount).toBe(1);
    await read.execute(student, thread.id);
    const after = await list.execute(student);
    expect(after[0]?.unreadCount).toBe(0);
  });

  it('replies once after the delay and never in production', async () => {
    const { open, send, list, responder, repository } = setup();
    const { thread } = await open.execute(student);
    await send.execute(student, thread.id, 'سوال');
    const now = new Date(Date.now() + 5000);
    await responder.maybeReply(thread.id, 'support-1', now);
    await responder.maybeReply(thread.id, 'support-1', now);
    const messages = await repository.listMessages(thread.id, null, 50);
    expect(
      messages.filter((item) => item.senderId === 'support-1'),
    ).toHaveLength(2);
    expect((await list.execute(student))[0]?.unreadCount).toBe(1);
  });

  it('does not auto-reply when disabled', async () => {
    const { open, send, repository, responder } = setup({
      'app.messaging.demoAutoreply': false,
    });
    const { thread } = await open.execute(student);
    await send.execute(student, thread.id, 'سوال');
    await responder.maybeReply(
      thread.id,
      'support-1',
      new Date(Date.now() + 5000),
    );
    expect(await repository.listMessages(thread.id, null, 50)).toHaveLength(2);
  });

  it('simulates a reply and denies non-participants', async () => {
    const { open, simulate } = setup();
    const { thread } = await open.execute(student);
    const reply = await simulate.execute(student, thread.id, 'پاسخ دمو');
    expect(reply.senderId).toBe('support-1');
    const other: AuthUser = { ...student, id: 'other' };
    await expect(simulate.execute(other, thread.id)).rejects.toThrow();
  });
});
