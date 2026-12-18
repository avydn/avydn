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

const SUMMARY_NOW = new Date('2026-01-01T10:00:00.000Z');

type SummaryRow = {
  id: string;
  subject: string;
  title: string;
  archivedAt: Date | null;
  updatedAt: Date;
  messages: Array<{
    role: string;
    content: string;
    attachments: Array<{ id: string }>;
  }>;
};

type SummaryFindManyArgs = {
  where: {
    studentId?: string;
    archivedAt?: unknown;
    OR?: unknown[];
  };
  orderBy: unknown;
  skip: number;
  take: number;
  select: {
    messages: {
      where: { role: string };
      orderBy: { createdAt: string };
      take: number;
      select: {
        content?: boolean;
        role?: boolean;
        attachments: { select: { id: boolean }; take: number };
      };
    };
  };
};

type SummaryCountRow = { conversationId: string; _count: { _all: number } };
type SummaryFallbackRow = { conversationId: string; content: string };

function summaryRow(overrides: Partial<SummaryRow> = {}): SummaryRow {
  return {
    id: 'conv-1',
    subject: 'math',
    title: 'سوال',
    archivedAt: null,
    updatedAt: SUMMARY_NOW,
    messages: [{ role: 'user', content: 'سلام', attachments: [] }],
    ...overrides,
  };
}

function makeListPrisma(
  options: {
    rows?: SummaryRow[];
    total?: number;
    counts?: SummaryCountRow[];
    fallbackMessages?: SummaryFallbackRow[];
  } = {},
) {
  const rows = options.rows ?? [];
  const findMany = jest.fn<Promise<SummaryRow[]>, [SummaryFindManyArgs]>();
  findMany.mockResolvedValue(rows);
  const count = jest.fn<Promise<number>, [{ where: unknown }]>();
  count.mockResolvedValue(options.total ?? rows.length);
  const groupBy = jest.fn<
    Promise<SummaryCountRow[]>,
    [{ by: string[]; where: unknown; _count: unknown }]
  >();
  groupBy.mockResolvedValue(options.counts ?? []);
  const messageFindMany = jest.fn<
    Promise<SummaryFallbackRow[]>,
    [{ where: unknown; orderBy: unknown; distinct: string[]; select: unknown }]
  >();
  messageFindMany.mockResolvedValue(options.fallbackMessages ?? []);

  const prisma = {
    conversation: { findMany, count },
    message: { groupBy, findMany: messageFindMany },
  };
  const repo = new PrismaConversationRepository(
    prisma as unknown as PrismaService,
  );
  return { repo, findMany, count, groupBy, messageFindMany };
}

describe('PrismaConversationRepository listSummaries (#121)', () => {
  it('reads only one page with stable ordering and selects only summary fields', async () => {
    const { repo, findMany } = makeListPrisma({
      rows: [summaryRow()],
      total: 42,
    });

    const result = await repo.listSummaries(USER_ID, {
      page: 3,
      pageSize: 10,
    });

    expect(result).toMatchObject({ total: 42, page: 3, pageSize: 10 });
    expect(result.items).toHaveLength(1);
    expect(findMany).toHaveBeenCalledTimes(1);
    const args = findMany.mock.calls[0][0];
    expect(args.skip).toBe(20);
    expect(args.take).toBe(10);
    expect(args.orderBy).toEqual([{ lastMessageAt: 'desc' }, { id: 'desc' }]);
    expect(args.select.messages).toMatchObject({
      where: { role: 'user' },
      orderBy: { createdAt: 'desc' },
      take: 1,
      select: { attachments: { select: { id: true }, take: 1 } },
    });
  });

  it('applies archive filter and server-side search to both page and count queries', async () => {
    const { repo, findMany, count } = makeListPrisma();

    await repo.listSummaries(USER_ID, {
      q: '  معادله ',
      archived: false,
      page: 1,
      pageSize: 20,
    });
    await repo.listSummaries(USER_ID, { archived: true });

    const firstWhere = findMany.mock.calls[0][0].where;
    expect(firstWhere).toMatchObject({
      studentId: USER_ID,
      archivedAt: null,
    });
    expect(firstWhere.OR).toEqual([
      { title: { contains: 'معادله', mode: 'insensitive' } },
      {
        messages: {
          some: { content: { contains: 'معادله', mode: 'insensitive' } },
        },
      },
    ]);
    expect(count).toHaveBeenNthCalledWith(1, { where: firstWhere });
    expect(findMany.mock.calls[1][0].where.archivedAt).toEqual({ not: null });
  });

  it('builds preview and message count for the page with bounded message queries', async () => {
    const { repo, groupBy, messageFindMany } = makeListPrisma({
      rows: [
        summaryRow({
          id: 'conv-1',
          messages: [{ role: 'user', content: 'آخرین سوال', attachments: [] }],
        }),
        summaryRow({ id: 'conv-2', messages: [] }),
      ],
      counts: [{ conversationId: 'conv-1', _count: { _all: 4 } }],
      fallbackMessages: [{ conversationId: 'conv-2', content: 'پیام خوش‌آمد' }],
    });

    const result = await repo.listSummaries(USER_ID, {});

    expect(result.items).toEqual([
      expect.objectContaining({
        id: 'conv-1',
        preview: 'آخرین سوال',
        messageCount: 4,
      }),
      expect.objectContaining({
        id: 'conv-2',
        preview: 'پیام خوش‌آمد',
        messageCount: 0,
      }),
    ]);
    expect(groupBy).toHaveBeenCalledWith({
      by: ['conversationId'],
      where: {
        conversationId: { in: ['conv-1', 'conv-2'] },
        role: { not: 'system' },
      },
      _count: { _all: true },
    });
    expect(messageFindMany).toHaveBeenCalledTimes(1);
    expect(messageFindMany).toHaveBeenCalledWith({
      where: { conversationId: { in: ['conv-2'] } },
      orderBy: { createdAt: 'desc' },
      distinct: ['conversationId'],
      select: { conversationId: true, content: true },
    });
  });

  it('previews an attachment-only question as a homework photo', async () => {
    const { repo } = makeListPrisma({
      rows: [
        summaryRow({
          messages: [
            { role: 'user', content: '', attachments: [{ id: 'att-1' }] },
          ],
        }),
      ],
    });

    const result = await repo.listSummaries(USER_ID, {});
    expect(result.items[0].preview).toBe('عکس تکلیف');
  });

  it('does not run message queries when the page is empty but keeps the real total', async () => {
    const { repo, groupBy, messageFindMany } = makeListPrisma({
      rows: [],
      total: 5,
    });

    const result = await repo.listSummaries(USER_ID, {
      page: 2,
      pageSize: 20,
    });

    expect(result).toEqual({ items: [], total: 5, page: 2, pageSize: 20 });
    expect(groupBy).not.toHaveBeenCalled();
    expect(messageFindMany).not.toHaveBeenCalled();
  });
});

describe('InMemoryConversationRepository listSummaries parity (#121)', () => {
  function seedSummaryConversation(
    repo: InMemoryConversationRepository,
    input: {
      id: string;
      lastMessageAt: Date;
      archivedAt?: Date | null;
      messages: Array<{
        role: 'user' | 'assistant' | 'system';
        content: string;
      }>;
    },
  ): void {
    repo.seed({
      id: input.id,
      studentId: USER_ID,
      subject: 'math',
      title: `عنوان ${input.id}`,
      archivedAt: input.archivedAt ?? null,
      createdAt: input.lastMessageAt,
      updatedAt: input.lastMessageAt,
      lastMessageAt: input.lastMessageAt,
      messages: input.messages.map((message, index) => ({
        id: `${input.id}-m${index}`,
        conversationId: input.id,
        role: message.role,
        content: message.content,
        createdAt: new Date(
          input.lastMessageAt.getTime() -
            (input.messages.length - index) * 1000,
        ),
        attachments: [],
      })),
    });
  }

  it('pages in lastMessageAt order with a stable id tiebreaker', async () => {
    const repo = new InMemoryConversationRepository();
    seedSummaryConversation(repo, {
      id: 'conv-b',
      lastMessageAt: new Date('2026-01-03T00:00:00Z'),
      messages: [{ role: 'user', content: 'ب' }],
    });
    seedSummaryConversation(repo, {
      id: 'conv-a',
      lastMessageAt: new Date('2026-01-03T00:00:00Z'),
      messages: [{ role: 'user', content: 'ا' }],
    });
    seedSummaryConversation(repo, {
      id: 'conv-c',
      lastMessageAt: new Date('2026-01-02T00:00:00Z'),
      messages: [{ role: 'user', content: 'ج' }],
    });

    const first = await repo.listSummaries(USER_ID, { page: 1, pageSize: 2 });
    const second = await repo.listSummaries(USER_ID, { page: 2, pageSize: 2 });

    expect(first.items.map((item) => item.id)).toEqual(['conv-b', 'conv-a']);
    expect(first.total).toBe(3);
    expect(second.items.map((item) => item.id)).toEqual(['conv-c']);
  });

  it('searches every message, not only the first page or the preview', async () => {
    const repo = new InMemoryConversationRepository();
    seedSummaryConversation(repo, {
      id: 'conv-old',
      lastMessageAt: new Date('2026-01-01T00:00:00Z'),
      messages: [
        { role: 'user', content: 'سوال درباره مشتق' },
        { role: 'assistant', content: 'پاسخ' },
        { role: 'user', content: 'سوال تازه' },
        { role: 'assistant', content: 'پاسخ تازه' },
      ],
    });
    seedSummaryConversation(repo, {
      id: 'conv-new',
      lastMessageAt: new Date('2026-01-02T00:00:00Z'),
      messages: [{ role: 'user', content: 'معادله' }],
    });

    const result = await repo.listSummaries(USER_ID, {
      q: 'مشتق',
      page: 1,
      pageSize: 1,
    });

    expect(result.total).toBe(1);
    expect(result.items.map((item) => item.id)).toEqual(['conv-old']);
  });

  it('previews the latest user message and excludes system messages from the count', async () => {
    const repo = new InMemoryConversationRepository();
    seedSummaryConversation(repo, {
      id: 'conv-1',
      lastMessageAt: new Date('2026-01-01T00:00:00Z'),
      messages: [
        { role: 'system', content: 'خوش آمدید' },
        { role: 'user', content: 'سوال اول' },
        { role: 'assistant', content: 'پاسخ اول' },
        { role: 'user', content: 'سوال دوم' },
        { role: 'assistant', content: 'پاسخ دوم' },
      ],
    });
    seedSummaryConversation(repo, {
      id: 'conv-2',
      lastMessageAt: new Date('2026-01-02T00:00:00Z'),
      messages: [{ role: 'system', content: 'فقط خوش آمدید' }],
    });

    const result = await repo.listSummaries(USER_ID, {});
    const byId = new Map(result.items.map((item) => [item.id, item]));
    expect(byId.get('conv-1')).toMatchObject({
      preview: 'سوال دوم',
      messageCount: 4,
    });
    expect(byId.get('conv-2')).toMatchObject({
      preview: 'فقط خوش آمدید',
      messageCount: 0,
    });
  });

  it('filters by archived state before paging', async () => {
    const repo = new InMemoryConversationRepository();
    seedSummaryConversation(repo, {
      id: 'conv-active',
      lastMessageAt: new Date('2026-01-02T00:00:00Z'),
      messages: [{ role: 'user', content: 'فعال' }],
    });
    seedSummaryConversation(repo, {
      id: 'conv-archived',
      lastMessageAt: new Date('2026-01-01T00:00:00Z'),
      archivedAt: new Date('2026-01-01T01:00:00Z'),
      messages: [{ role: 'user', content: 'بایگانی' }],
    });

    const archived = await repo.listSummaries(USER_ID, { archived: true });
    expect(archived.total).toBe(1);
    expect(archived.items.map((item) => item.id)).toEqual(['conv-archived']);
  });
});
