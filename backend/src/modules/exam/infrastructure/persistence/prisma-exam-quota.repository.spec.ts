import { PrismaService } from '../../../../prisma/prisma.service';
import { InMemoryExamQuotaRepository } from '../../testing/in-memory-exam.repository';
import { PrismaExamQuotaRepository } from './prisma-exam.repository';

const USER_ID = '11111111-1111-1111-1111-111111111111';
const MONTH = '2026-12';

type CapturedQuery = { sql: string; values: unknown[] };

type QuotaRow = {
  user_id: string;
  month: string;
  exams_created: number;
  exams_limit: number;
};

function makeRepo(queryRawResult: QuotaRow[], executeRawResult = 1) {
  const queries: CapturedQuery[] = [];
  const commands: CapturedQuery[] = [];
  const queryRaw = jest.fn(
    (strings: TemplateStringsArray, ...values: unknown[]) => {
      queries.push({ sql: strings.join('?'), values });
      return Promise.resolve(queryRawResult);
    },
  );
  const executeRaw = jest.fn(
    (strings: TemplateStringsArray, ...values: unknown[]) => {
      commands.push({ sql: strings.join('?'), values });
      return Promise.resolve(executeRawResult);
    },
  );
  const create = jest.fn();
  const update = jest.fn();
  const findUnique = jest.fn();
  const prisma = {
    $queryRaw: queryRaw,
    $executeRaw: executeRaw,
    examCreationQuota: { create, update, findUnique },
  };
  const repo = new PrismaExamQuotaRepository(
    prisma as unknown as PrismaService,
  );
  return { repo, queries, commands, queryRaw, create, update };
}

describe('PrismaExamQuotaRepository atomic claim (#133)', () => {
  it('claims with a single INSERT ... ON CONFLICT ... WHERE ... RETURNING statement', async () => {
    const { repo, queries, create, update } = makeRepo([
      { user_id: USER_ID, month: MONTH, exams_created: 2, exams_limit: 5 },
    ]);

    const claimed = await repo.tryConsume(USER_ID, MONTH, 5);

    expect(claimed).toEqual({
      userId: USER_ID,
      month: MONTH,
      examsCreated: 2,
      examsLimit: 5,
    });
    expect(queries).toHaveLength(1);
    const [{ sql, values }] = queries;
    expect(sql).toContain('INSERT INTO "exam_creation_quotas"');
    expect(sql).toContain('ON CONFLICT ("user_id", "month") DO UPDATE');
    expect(sql).toContain(
      '"exam_creation_quotas"."exams_created" < EXCLUDED."exams_limit"',
    );
    expect(sql).toContain('RETURNING');
    expect(values).toContain(USER_ID);
    expect(values).toContain(MONTH);
    expect(values).toContain(5);
    // No read-modify-write through the ORM: the old create-then-update pair
    // was what produced P2002 on the first concurrent request.
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('returns null and mutates nothing when the atomic guard yields no row', async () => {
    const { repo, queries, create, update } = makeRepo([]);

    await expect(repo.tryConsume(USER_ID, MONTH, 5)).resolves.toBeNull();
    expect(queries).toHaveLength(1);
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('returns null without querying for a non-positive limit', async () => {
    const { repo, queryRaw } = makeRepo([]);

    await expect(repo.tryConsume(USER_ID, MONTH, 0)).resolves.toBeNull();
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('releases with a guarded decrement that never goes below zero', async () => {
    const { repo, commands } = makeRepo([], 1);

    await repo.release(USER_ID, MONTH);

    expect(commands).toHaveLength(1);
    const [{ sql, values }] = commands;
    expect(sql).toContain('UPDATE "exam_creation_quotas"');
    expect(sql).toContain('"exams_created" - 1');
    expect(sql).toContain('"exams_created" > 0');
    expect(values).toContain(USER_ID);
    expect(values).toContain(MONTH);
  });
});

describe('InMemoryExamQuotaRepository parity (#133)', () => {
  it('never exceeds the limit under concurrent claims', async () => {
    const repo = new InMemoryExamQuotaRepository();

    const results = await Promise.all(
      Array.from({ length: 5 }, () => repo.tryConsume(USER_ID, MONTH, 3)),
    );

    expect(results.filter((row) => row !== null)).toHaveLength(3);
    expect(await repo.get(USER_ID, MONTH)).toMatchObject({
      examsCreated: 3,
      examsLimit: 3,
    });
  });

  it('applies an upgraded limit to a row that was capped under the old one', async () => {
    const repo = new InMemoryExamQuotaRepository();
    await repo.tryConsume(USER_ID, MONTH, 1);
    await expect(repo.tryConsume(USER_ID, MONTH, 1)).resolves.toBeNull();

    await expect(repo.tryConsume(USER_ID, MONTH, 5)).resolves.toMatchObject({
      examsCreated: 2,
      examsLimit: 5,
    });
  });

  it('release returns a unit and floors at zero', async () => {
    const repo = new InMemoryExamQuotaRepository();
    await repo.tryConsume(USER_ID, MONTH, 3);

    await repo.release(USER_ID, MONTH);
    expect((await repo.get(USER_ID, MONTH))?.examsCreated).toBe(0);

    await repo.release(USER_ID, MONTH);
    expect((await repo.get(USER_ID, MONTH))?.examsCreated).toBe(0);
  });
});
