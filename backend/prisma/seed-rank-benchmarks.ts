/**
 * Seed illustrative rank benchmarks (idempotent upsert by year/track/traz).
 *
 * The full verified dataset lands in phase 6; these rows only keep the rank
 * estimation pipeline exercisable until then. Every row is marked
 * `source="illustrative"` so consumers can never mistake it for official data.
 *
 * Run: npm run prisma:seed:rank
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma-client/client';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is required.');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const ILLUSTRATIVE_BENCHMARKS: {
  year: number;
  track: string;
  traz: number;
  rank: number;
}[] = [
  { year: 1403, track: 'math-physics', traz: 13000, rank: 1 },
  { year: 1403, track: 'math-physics', traz: 11000, rank: 5000 },
  { year: 1403, track: 'math-physics', traz: 9000, rank: 30000 },
  { year: 1403, track: 'experimental', traz: 13000, rank: 1 },
  { year: 1403, track: 'experimental', traz: 11000, rank: 5000 },
  { year: 1403, track: 'experimental', traz: 9000, rank: 30000 },
  { year: 1403, track: 'humanities', traz: 12000, rank: 1 },
  { year: 1403, track: 'humanities', traz: 10000, rank: 5000 },
  { year: 1403, track: 'humanities', traz: 8000, rank: 30000 },
];

async function main(): Promise<void> {
  for (const row of ILLUSTRATIVE_BENCHMARKS) {
    await prisma.rankBenchmark.upsert({
      where: { year_track_traz: row },
      create: { ...row, source: 'illustrative' },
      update: { rank: row.rank, source: 'illustrative' },
    });
  }
  console.log(`Seeded ${ILLUSTRATIVE_BENCHMARKS.length} rank benchmarks.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
