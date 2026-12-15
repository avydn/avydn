import { PrismaService } from '../../../../prisma/prisma.service';
import { dateToDayKey, tehranDayDate } from '../../domain/quota-day';
import { InMemoryConversationRepository } from '../../testing/in-memory-conversation.repository';
import { PrismaConversationRepository } from './prisma-conversation.repository';

const USER_ID = '33333333-3333-3333-3333-333333333333';

type CapturedQuery = { sql: string; values: unknown[] };

function conversationRow(now: Date) {
  return {
    id: 'conv-1',
    studentId: USER_ID,
    subject: 'math',
    title: 'سوال',
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
    lastMessageAt: now,
    messages: [
      {
        id: 'msg-1',
        conversationId: 'conv-1',
        role: 'user',
        content: 'سلام',
        metaJson: null,
        createdAt: now,
        attachments: [],
      },
    ],
  };
}

function makePrismaRepo(queryRawResult: Array<{ ai_questions_used: number }>) {
  const now = new Date();
  const captured: CapturedQuery[] = [];
  const queryRaw = jest.fn(
    (strings: TemplateStringsArray, ...values: unknown[]) => {
      captured.push({ sql: strings.join('?'), values });
      return Promise.resolve(queryRawResult);
    },
  );
  const create = jest.fn(() => Promise.resolve(conversationRow(now)));
  const tx = { $queryRaw: queryRaw, conversation: { create } };
  const prisma = {
    $transaction: (callback: (txArg: typeof tx) => Promise<unknown>) =>
      callback(tx),
  };
  const repo = new PrismaConversationRepository(
    prisma as unknown as PrismaService,
  );
  return { repo, captured, queryRaw, create };
}

describe('PrismaConversationRepository quota consumption (#20)', () => {
  const day = tehranDayDate();

  function createInput(limit: number) {
    const now = new Date();
    return {
      id: 'conv-1',
      studentId: USER_ID,
      subject: 'math',
      title: 'سوال',
      createdAt: now,
      lastMessageAt: now,
      messages: [
        { id: 'msg-1', role: 'user' as const, content: 'سلام', createdAt: now },
      ],
      quota: { userId: USER_ID, day, limit },
    };
  }

  it('consumes quota with a single atomic INSERT ... ON CONFLICT statement', async () => {
    const { repo, captured, create } = makePrismaRepo([
      { ai_questions_used: 1 },
    ]);

    const created = await repo.create(createInput(10));

    expect(created.id).toBe('conv-1');
    expect(create).toHaveBeenCalledTimes(1);
    expect(captured).toHaveLength(1);
    const [{ sql, values }] = captured;
    expect(sql).toContain('INSERT INTO "usage_quotas"');
    expect(sql).toContain('ON CONFLICT ("user_id", "day") DO UPDATE');
    expect(sql).toContain('"usage_quotas"."ai_questions_used" <');
    expect(sql).toContain('EXCLUDED."ai_questions_limit"');
    expect(values).toContain(USER_ID);
    expect(values).toContain(dateToDayKey(day));
    expect(values).toContain(10);
  });

  it('rejects with DAILY_LIMIT and writes nothing when the atomic guard returns no row', async () => {
    const { repo, queryRaw, create } = makePrismaRepo([]);

    await expect(repo.create(createInput(10))).rejects.toMatchObject({
      code: 'DAILY_LIMIT',
    });
    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects a non-positive limit without touching the database', async () => {
    const { repo, queryRaw, create } = makePrismaRepo([
      { ai_questions_used: 1 },
    ]);

    await expect(repo.create(createInput(0))).rejects.toMatchObject({
      code: 'DAILY_LIMIT',
    });
    expect(queryRaw).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
});

describe('InMemoryConversationRepository quota under concurrency (#20)', () => {
  it('never exceeds the limit when creates race for the last question', async () => {
    const repo = new InMemoryConversationRepository();
    const day = tehranDayDate();
    repo.seedUsage(USER_ID, { date: dateToDayKey(day), used: 9, limit: 10 });

    const attempts = Array.from({ length: 5 }, (_, index) => {
      const now = new Date();
      return repo.create({
        id: `conv-race-${index}`,
        studentId: USER_ID,
        subject: 'math',
        title: 'سوال',
        createdAt: now,
        lastMessageAt: now,
        messages: [
          {
            id: `msg-race-${index}`,
            role: 'user',
            content: 'سلام',
            createdAt: now,
          },
        ],
        quota: { userId: USER_ID, day, limit: 10 },
      });
    });

    const results = await Promise.allSettled(attempts);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(4);
    for (const result of rejected) {
      expect(result.status).toBe('rejected');
      if (result.status === 'rejected') {
        expect(result.reason).toMatchObject({ code: 'DAILY_LIMIT' });
      }
    }

    const usage = await repo.getUsage(USER_ID, day);
    expect(usage.used).toBe(10);
    expect(usage.used).toBeLessThanOrEqual(usage.limit);
  });
});
