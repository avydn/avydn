import type { PrismaService } from '../../../../prisma/prisma.service';
import { tehranDayStart } from '../../domain/dates';
import { PrismaStudySessionRepository } from './prisma-study-session.repository';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';

type CapturedQuery = { sql: string; values: unknown[] };

function makeRepo(queryRawResult: Array<{ active_days: bigint }>) {
  const captured: CapturedQuery[] = [];
  const queryRaw = jest.fn(
    (strings: TemplateStringsArray, ...values: unknown[]) => {
      captured.push({ sql: strings.join('?'), values });
      return Promise.resolve(queryRawResult);
    },
  );
  const prisma = { $queryRaw: queryRaw };
  const repo = new PrismaStudySessionRepository(
    prisma as unknown as PrismaService,
  );
  return { repo, captured };
}

describe('PrismaStudySessionRepository active days (#234)', () => {
  it('counts distinct Tehran days with one parameterized query', async () => {
    const { repo, captured } = makeRepo([{ active_days: 61n }]);

    await expect(
      repo.countActiveDays(STUDENT_ID, '2026-01-01', '2026-03-03'),
    ).resolves.toBe(61);

    expect(captured).toHaveLength(1);
    const [{ sql, values }] = captured;
    expect(sql).toContain('COUNT(DISTINCT');
    expect(sql).toContain('"study_sessions"');
    // Tehran day bounds are passed as parameters, never interpolated.
    expect(values).toEqual([
      STUDENT_ID,
      tehranDayStart('2026-01-01'),
      tehranDayStart('2026-03-04'),
    ]);
  });

  it('returns zero when the query finds no row', async () => {
    const { repo } = makeRepo([]);

    await expect(
      repo.countActiveDays(STUDENT_ID, '2026-01-01', '2026-01-02'),
    ).resolves.toBe(0);
  });
});
