import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma-client/client';
import { PrismaService } from '../../../../prisma/prisma.service';
import type {
  ExamAccess,
  ExamQuestionLink,
  ExamRecord,
  ExamStatus,
} from '../../domain/exam';
import type {
  QuestionBankRecord,
  QuestionChoice,
  QuestionDifficulty,
  QuestionType,
  QuestionVisibility,
} from '../../domain/question';
import type {
  CreateExamRecordInput,
  ExamQuotaRecord,
  ExamQuotaRepository,
  ExamRepository,
  ListExamsQuery,
  UpdateExamRecordInput,
} from './exam.repository';

type QuestionRow = {
  id: string;
  type: QuestionType;
  difficulty: QuestionDifficulty;
  grade: number;
  subject: string;
  topic: string;
  stem: string;
  choicesJson: Prisma.JsonValue | null;
  correctKey: string | null;
  essayRubric: string | null;
  source: string;
  year: number | null;
  isActive: boolean;
  ownerUserId: string | null;
  visibility: QuestionVisibility;
  createdAt: Date;
  updatedAt: Date;
};

type ExamQuestionRow = {
  id: string;
  questionId: string;
  sortOrder: number;
  points: number;
  question: QuestionRow;
};

type ExamRow = {
  id: string;
  creatorUserId: string;
  ownerStudentId: string | null;
  title: string;
  grade: number;
  subject: string;
  topic: string | null;
  difficulty: QuestionDifficulty | null;
  status: ExamStatus;
  questionCount: number;
  includeAnswerKey: boolean;
  access: ExamAccess;
  durationMinutes: number | null;
  createdAt: Date;
  updatedAt: Date;
  questions?: ExamQuestionRow[];
};

@Injectable()
export class PrismaExamRepository implements ExamRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateExamRecordInput): Promise<ExamRecord> {
    const row = await this.prisma.exam.create({
      data: {
        id: input.id,
        creatorUserId: input.creatorUserId,
        ownerStudentId: input.ownerStudentId,
        title: input.title,
        grade: input.grade,
        subject: input.subject,
        topic: input.topic,
        difficulty: input.difficulty,
        status: input.status,
        questionCount: input.questions.length,
        includeAnswerKey: input.includeAnswerKey,
        access: input.access,
        durationMinutes: input.durationMinutes,
        questions: {
          create: input.questions.map((item) => ({
            id: item.id,
            questionId: item.questionId,
            sortOrder: item.sortOrder,
            points: item.points,
          })),
        },
      },
      include: {
        questions: {
          include: { question: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    return this.map(row);
  }

  async findById(id: string): Promise<ExamRecord | null> {
    const row = await this.prisma.exam.findUnique({
      where: { id },
      include: {
        questions: {
          include: { question: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    return row ? this.map(row) : null;
  }

  async findByIds(ids: string[]): Promise<ExamRecord[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.exam.findMany({
      where: { id: { in: [...new Set(ids)] } },
      include: {
        questions: {
          include: { question: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    return rows.map((row) => this.map(row));
  }

  async list(query: ListExamsQuery): Promise<ExamRecord[]> {
    const rows = await this.prisma.exam.findMany({
      where: {
        creatorUserId: query.creatorUserId,
        ownerStudentId: query.ownerStudentId,
        status: query.status,
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => this.map(row));
  }

  async listAvailableForStudent(
    studentId: string,
    grade: number | null,
  ): Promise<ExamRecord[]> {
    const rows = await this.prisma.exam.findMany({
      where: {
        status: 'ready',
        questionCount: { gt: 0 },
        OR: [
          { access: 'public' },
          { ownerStudentId: studentId },
          ...(grade != null ? [{ access: 'cohort' as const, grade }] : []),
        ],
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => this.map(row as unknown as ExamRow));
  }

  async update(id: string, input: UpdateExamRecordInput): Promise<ExamRecord> {
    const row = await this.prisma.exam.update({
      where: { id },
      data: {
        title: input.title,
        status: input.status,
        includeAnswerKey: input.includeAnswerKey,
      },
      include: {
        questions: {
          include: { question: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    return this.map(row);
  }

  async delete(id: string): Promise<void> {
    await this.prisma.exam.delete({ where: { id } });
  }

  private map(row: ExamRow): ExamRecord {
    return {
      id: row.id,
      creatorUserId: row.creatorUserId,
      ownerStudentId: row.ownerStudentId,
      title: row.title,
      grade: row.grade,
      subject: row.subject,
      topic: row.topic,
      difficulty: row.difficulty,
      status: row.status,
      questionCount: row.questionCount,
      includeAnswerKey: row.includeAnswerKey,
      access: row.access,
      durationMinutes: row.durationMinutes,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      questions: row.questions?.map((item) => this.mapLink(item)),
    };
  }

  private mapLink(row: ExamQuestionRow): ExamQuestionLink {
    return {
      id: row.id,
      questionId: row.questionId,
      sortOrder: row.sortOrder,
      points: row.points,
      question: mapQuestion(row.question),
    };
  }
}

@Injectable()
export class PrismaExamQuotaRepository implements ExamQuotaRepository {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string, month: string): Promise<ExamQuotaRecord | null> {
    const row = await this.prisma.examCreationQuota.findUnique({
      where: { userId_month: { userId, month } },
    });
    return row
      ? {
          userId: row.userId,
          month: row.month,
          examsCreated: row.examsCreated,
          examsLimit: row.examsLimit,
        }
      : null;
  }

  // Atomic claim (#133): one statement check-and-increments under the row
  // lock, so parallel requests can never pass the cap and the first request
  // on a new month cannot hit P2002 (ON CONFLICT handles the insert). An
  // empty RETURNING means the cap was already reached and nothing was
  // written. The guard compares against EXCLUDED so a plan upgrade takes
  // effect even when the stored limit is the old, lower one.
  async tryConsume(
    userId: string,
    month: string,
    limit: number,
  ): Promise<ExamQuotaRecord | null> {
    if (limit < 1) return null;
    const rows = await this.prisma.$queryRaw<ExamQuotaRow[]>`
      INSERT INTO "exam_creation_quotas"
        ("user_id", "month", "exams_created", "exams_limit", "updated_at")
      VALUES
        (CAST(${userId} AS UUID), ${month}, 1, ${limit}, now())
      ON CONFLICT ("user_id", "month") DO UPDATE
        SET "exams_created" = "exam_creation_quotas"."exams_created" + 1,
            "exams_limit" = EXCLUDED."exams_limit",
            "updated_at" = now()
      WHERE "exam_creation_quotas"."exams_created" < EXCLUDED."exams_limit"
      RETURNING "user_id", "month", "exams_created", "exams_limit"
    `;
    const row = rows[0];
    if (!row) return null;
    return {
      userId: row.user_id,
      month: row.month,
      examsCreated: row.exams_created,
      examsLimit: row.exams_limit,
    };
  }

  // Compensating release for a claim whose exam was not created (#133).
  // Guarded at zero so a double release can never go negative.
  async release(userId: string, month: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "exam_creation_quotas"
      SET "exams_created" = "exams_created" - 1,
          "updated_at" = now()
      WHERE "user_id" = CAST(${userId} AS UUID)
        AND "month" = ${month}
        AND "exams_created" > 0
    `;
  }
}

type ExamQuotaRow = {
  user_id: string;
  month: string;
  exams_created: number;
  exams_limit: number;
};

function mapQuestion(row: QuestionRow): QuestionBankRecord {
  return {
    id: row.id,
    type: row.type,
    difficulty: row.difficulty,
    grade: row.grade,
    subject: row.subject,
    topic: row.topic,
    stem: row.stem,
    choices: parseChoices(row.choicesJson),
    correctKey: row.correctKey,
    essayRubric: row.essayRubric,
    source: row.source,
    year: row.year,
    isActive: row.isActive,
    ownerUserId: row.ownerUserId,
    visibility: row.visibility,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function parseChoices(value: Prisma.JsonValue | null): QuestionChoice[] | null {
  if (value == null) return null;
  if (!Array.isArray(value)) return null;
  const choices: QuestionChoice[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    if (typeof record.key !== 'string' || typeof record.text !== 'string') {
      continue;
    }
    choices.push({ key: record.key, text: record.text });
  }
  return choices.length > 0 ? choices : null;
}
