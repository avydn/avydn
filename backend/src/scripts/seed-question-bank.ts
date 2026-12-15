/**
 * Seed sample question bank for Exam Builder (F-EX-001…005).
 * Reads fun multiple-choice templates from prisma/data/fun-question-bank.json
 * and inserts an expanded copy for every grade × subject.
 *
 * Run: npm run prisma:seed:questions
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient } from '../generated/prisma-client/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { SUBJECT_IDS } from '../modules/ai-tutor/domain/subjects';
import {
  FUN_QUESTION_GRADES,
  FUN_QUESTIONS_PER_SLOT,
  assertFunQuestionBankCoverage,
  expandFunQuestionBank,
  type FunQuestionBankFile,
} from '../modules/exam/domain/fun-question-catalog';

const INSERT_CHUNK = 500;

function resolveJsonPath(): string {
  const candidates = [
    join(process.cwd(), 'prisma/data/fun-question-bank.json'),
    join(__dirname, '../../prisma/data/fun-question-bank.json'),
  ];
  const found = candidates.find((path) => existsSync(path));
  if (!found) {
    throw new Error(`fun-question-bank.json not found (cwd=${process.cwd()})`);
  }
  return found;
}

function loadBankFile(): FunQuestionBankFile {
  const raw = JSON.parse(
    readFileSync(resolveJsonPath(), 'utf8'),
  ) as FunQuestionBankFile;
  assertFunQuestionBankCoverage(raw);
  return raw;
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is required');
  }

  const file = loadBankFile();
  const questions = expandFunQuestionBank(file);

  const pool = new Pool({ connectionString: url });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  const existing = await prisma.questionBankItem.findMany({
    where: { visibility: 'catalog', ownerUserId: null },
    select: { grade: true, subject: true, stem: true },
  });
  const seen = new Set(
    existing.map((row) => `${row.grade}|${row.subject}|${row.stem}`),
  );

  const pending = questions.filter((question) => {
    const key = `${question.grade}|${question.subject}|${question.stem}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  for (let i = 0; i < pending.length; i += INSERT_CHUNK) {
    const chunk = pending.slice(i, i + INSERT_CHUNK);
    await prisma.questionBankItem.createMany({
      data: chunk.map((question) => ({
        id: randomUUID(),
        type: question.type,
        difficulty: question.difficulty,
        grade: question.grade,
        subject: question.subject,
        topic: question.topic,
        stem: question.stem,
        choicesJson: question.choices,
        correctKey: question.correctKey,
        essayRubric: null,
        source: question.source,
        year: null,
        isActive: true,
        visibility: 'catalog',
      })),
    });
  }

  const slots = await prisma.questionBankItem.groupBy({
    by: ['grade', 'subject'],
    where: { isActive: true, visibility: 'catalog' },
    _count: { _all: true },
  });
  const slotCount = new Map(
    slots.map((row) => [`${row.grade}|${row.subject}`, row._count._all]),
  );
  const empty: string[] = [];
  for (const grade of FUN_QUESTION_GRADES) {
    for (const subject of SUBJECT_IDS) {
      const count = slotCount.get(`${grade}|${subject}`) ?? 0;
      if (count < FUN_QUESTIONS_PER_SLOT) {
        empty.push(`${grade}/${subject}:${count}`);
      }
    }
  }
  if (empty.length > 0) {
    throw new Error(
      `question bank still has thin slots after seed: ${empty.slice(0, 20).join(', ')}`,
    );
  }

  console.log(
    `Seeded ${pending.length} new fun questions (${questions.length} in JSON expansion; catalog already had ${existing.length}).`,
  );
  await prisma.$disconnect();
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
