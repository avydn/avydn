import { PrismaService } from '../../../../prisma/prisma.service';
import { PrismaMessagingRepository } from './prisma-messaging.repository';

const STUDENT = '11111111-1111-1111-1111-111111111111';
const SUPPORT = '22222222-2222-2222-2222-222222222222';
const THREAD = '33333333-3333-3333-3333-333333333333';
const T0 = new Date('2026-01-01T10:00:00.000Z');
const T1 = new Date('2026-01-01T10:05:00.000Z');

type MessageRow = {
  id: string;
  threadId: string;
  senderId: string;
  content: string;
  createdAt: Date;
};

function messageRow(overrides: Partial<MessageRow> = {}): MessageRow {
  return {
    id: 'm-1',
    threadId: THREAD,
    senderId: SUPPORT,
    content: 'سلام',
    createdAt: T0,
    ...overrides,
  };
}

function threadRow(overrides: Record<string, unknown> = {}) {
  return {
    id: THREAD,
    subject: 'پشتیبانی',
    createdByUserId: STUDENT,
    lastMessageAt: T1,
    createdAt: T0,
    participants: [
      {
        threadId: THREAD,
        userId: STUDENT,
        role: 'student',
        lastReadAt: T0,
        joinedAt: T0,
      },
      {
        threadId: THREAD,
        userId: SUPPORT,
        role: 'support',
        lastReadAt: null,
        joinedAt: T0,
      },
    ],
    messages: [messageRow({ id: 'last', createdAt: T1 })],
    ...overrides,
  };
}

type PrismaMock = {
  messageThread: {
    findMany: jest.Mock<Promise<unknown[]>, [unknown]>;
    findFirst: jest.Mock<Promise<unknown>, [unknown]>;
    create: jest.Mock<Promise<unknown>, [unknown]>;
    update: jest.Mock<Promise<unknown>, [unknown]>;
  };
  directMessage: {
    groupBy: jest.Mock<Promise<unknown[]>, [unknown]>;
    findFirst: jest.Mock<Promise<unknown>, [unknown]>;
    count: jest.Mock<Promise<number>, [unknown]>;
    create: jest.Mock<Promise<unknown>, [unknown]>;
  };
  $transaction: jest.Mock<Promise<unknown>, [unknown]>;
};

function makeRepo(
  options: {
    threads?: ReturnType<typeof threadRow>[];
    thread?: ReturnType<typeof threadRow> | null;
    createdThread?: ReturnType<typeof threadRow>;
    unread?: Array<{ threadId: string; _count: { _all: number } }>;
    lastMessage?: MessageRow | null;
    replies?: number;
  } = {},
) {
  const prisma: PrismaMock = {
    messageThread: {
      findMany: jest
        .fn<Promise<unknown[]>, [unknown]>()
        .mockResolvedValue(options.threads ?? []),
      findFirst: jest
        .fn<Promise<unknown>, [unknown]>()
        .mockResolvedValue(options.thread ?? null),
      create: jest
        .fn<Promise<unknown>, [unknown]>()
        .mockResolvedValue(options.createdThread ?? threadRow()),
      update: jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue({}),
    },
    directMessage: {
      groupBy: jest
        .fn<Promise<unknown[]>, [unknown]>()
        .mockResolvedValue(options.unread ?? []),
      findFirst: jest
        .fn<Promise<unknown>, [unknown]>()
        .mockResolvedValue(
          options.lastMessage === undefined
            ? messageRow()
            : options.lastMessage,
        ),
      count: jest
        .fn<Promise<number>, [unknown]>()
        .mockResolvedValue(options.replies ?? 0),
      create: jest
        .fn<Promise<unknown>, [unknown]>()
        .mockResolvedValue(messageRow()),
    },
    $transaction: jest.fn<Promise<unknown>, [unknown]>((arg: unknown) =>
      typeof arg === 'function'
        ? (arg as (tx: unknown) => Promise<unknown>)(prisma)
        : Promise.all(arg as Array<Promise<unknown>>),
    ),
  };
  const repo = new PrismaMessagingRepository(
    prisma as unknown as PrismaService,
  );
  return { repo, prisma };
}

describe('PrismaMessagingRepository bounded thread summaries (#122)', () => {
  it('lists threads with a single latest message and batched unread counts', async () => {
    const { repo, prisma } = makeRepo({
      threads: [threadRow()],
      unread: [{ threadId: THREAD, _count: { _all: 3 } }],
    });

    const result = await repo.listForUser(STUDENT);

    const findManyArgs = prisma.messageThread.findMany.mock.calls[0][0] as {
      where: unknown;
      include: { messages: unknown; participants: unknown };
      orderBy: unknown;
    };
    expect(findManyArgs.where).toEqual({
      participants: { some: { userId: STUDENT } },
    });
    expect(findManyArgs.orderBy).toEqual({ lastMessageAt: 'desc' });
    expect(findManyArgs.include.participants).toEqual({
      orderBy: { joinedAt: 'asc' },
    });
    expect(findManyArgs.include.messages).toEqual({
      orderBy: { createdAt: 'desc' },
      take: 1,
    });
    expect(prisma.directMessage.groupBy).toHaveBeenCalledTimes(1);
    expect(prisma.directMessage.groupBy).toHaveBeenCalledWith({
      by: ['threadId'],
      where: {
        threadId: { in: [THREAD] },
        senderId: { not: STUDENT },
        OR: [{ threadId: THREAD, createdAt: { gt: T0 } }],
      },
      _count: { _all: true },
    });
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(THREAD);
    expect(result[0].lastMessage?.id).toBe('last');
    expect(result[0].unreadCount).toBe(3);
  });

  it('skips the unread query when the user has no threads', async () => {
    const { repo, prisma } = makeRepo();

    expect(await repo.listForUser(STUDENT)).toEqual([]);
    expect(prisma.directMessage.groupBy).not.toHaveBeenCalled();
  });

  it('reads a single thread summary without loading its history', async () => {
    const { repo, prisma } = makeRepo({ thread: threadRow() });

    const thread = await repo.findForParticipant(THREAD, STUDENT);

    const findFirstArgs = prisma.messageThread.findFirst.mock.calls[0][0] as {
      where: unknown;
      include: { messages: unknown };
    };
    expect(findFirstArgs.where).toEqual({
      id: THREAD,
      participants: { some: { userId: STUDENT } },
    });
    expect(findFirstArgs.include.messages).toEqual({
      orderBy: { createdAt: 'desc' },
      take: 1,
    });
    expect(thread?.unreadCount).toBe(0);
  });

  it('counts unread against lastReadAt only for the requested participant', async () => {
    const { repo, prisma } = makeRepo({
      thread: threadRow({
        participants: [
          {
            threadId: THREAD,
            userId: STUDENT,
            role: 'student',
            lastReadAt: null,
            joinedAt: T0,
          },
        ],
      }),
    });

    await repo.findForParticipant(THREAD, STUDENT);

    const groupByArgs = prisma.directMessage.groupBy.mock.calls[0][0] as {
      where: { OR: unknown[] };
    };
    expect(groupByArgs.where.OR).toEqual([{ threadId: THREAD }]);
  });

  it('creates a thread and returns only its latest message', async () => {
    const { repo, prisma } = makeRepo();

    const thread = await repo.createThread({
      id: THREAD,
      subject: 'پشتیبانی',
      studentId: STUDENT,
      supportUserId: SUPPORT,
      welcomeContent: 'خوش آمدید',
      now: T0,
    });

    const createArgs = prisma.messageThread.create.mock.calls[0][0] as {
      include: { messages: unknown };
    };
    expect(createArgs.include.messages).toEqual({
      orderBy: { createdAt: 'desc' },
      take: 1,
    });
    expect(thread.id).toBe(THREAD);
  });
});

describe('PrismaMessagingRepository applyDemoReply (#122)', () => {
  const input = {
    threadId: THREAD,
    supportUserId: SUPPORT,
    content: 'پاسخ دمو',
    now: new Date('2026-01-01T10:10:00.000Z'),
    maxReplies: 3,
    minDelayMs: 4000,
  };

  it('reads only the latest message and counts matching replies', async () => {
    const { repo, prisma } = makeRepo({
      replies: 1,
      lastMessage: messageRow({
        senderId: STUDENT,
        createdAt: new Date(input.now.getTime() - 10_000),
      }),
    });

    await expect(repo.applyDemoReply(input)).resolves.toBe(true);

    expect(prisma.directMessage.findFirst).toHaveBeenCalledWith({
      where: { threadId: THREAD },
      orderBy: { createdAt: 'desc' },
      select: { senderId: true, createdAt: true },
    });
    expect(prisma.directMessage.count).toHaveBeenCalledWith({
      where: {
        threadId: THREAD,
        senderId: SUPPORT,
        content: 'پاسخ دمو',
      },
    });
    expect(prisma.directMessage.create).toHaveBeenCalledTimes(1);
    expect(prisma.messageThread.update).toHaveBeenCalledWith({
      where: { id: THREAD },
      data: { lastMessageAt: input.now },
    });
  });

  it('does not reply to its own latest message', async () => {
    const { repo, prisma } = makeRepo({
      lastMessage: messageRow({ senderId: SUPPORT }),
    });

    await expect(repo.applyDemoReply(input)).resolves.toBe(false);
    expect(prisma.directMessage.count).not.toHaveBeenCalled();
    expect(prisma.directMessage.create).not.toHaveBeenCalled();
  });

  it('does not reply before the minimum delay', async () => {
    const { repo, prisma } = makeRepo({
      lastMessage: messageRow({
        senderId: STUDENT,
        createdAt: new Date(input.now.getTime() - 1000),
      }),
    });

    await expect(repo.applyDemoReply(input)).resolves.toBe(false);
    expect(prisma.directMessage.create).not.toHaveBeenCalled();
  });

  it('stops at the reply cap', async () => {
    const { repo, prisma } = makeRepo({
      lastMessage: messageRow({
        senderId: STUDENT,
        createdAt: new Date(input.now.getTime() - 10_000),
      }),
      replies: input.maxReplies,
    });

    await expect(repo.applyDemoReply(input)).resolves.toBe(false);
    expect(prisma.directMessage.create).not.toHaveBeenCalled();
  });

  it('does nothing when the thread has no messages at all', async () => {
    const { repo, prisma } = makeRepo({ lastMessage: null });

    await expect(repo.applyDemoReply(input)).resolves.toBe(false);
    expect(prisma.directMessage.create).not.toHaveBeenCalled();
  });
});
