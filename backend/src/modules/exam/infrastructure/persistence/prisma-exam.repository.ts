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

  async upsertAndIncrement(
    userId: string,
    month: string,
    limit: number,
  ): Promise<ExamQuotaRecord> {
    const existing = await this.get(userId, month);
    if (!existing) {
      const created = await this.prisma.examCreationQuota.create({
        data: {
          userId,
          month,
          examsCreated: 1,
          examsLimit: limit,
        },
      });
      return {
        userId: created.userId,
        month: created.month,
        examsCreated: created.examsCreated,
        examsLimit: created.examsLimit,
      };
    }

    if (existing.examsCreated >= existing.examsLimit) {
      return existing;
    }

    const updated = await this.prisma.examCreationQuota.update({
      where: { userId_month: { userId, month } },
      data: {
        examsCreated: { increment: 1 },
        examsLimit: limit,
      },
    });
    return {
      userId: updated.userId,
      month: updated.month,
      examsCreated: updated.examsCreated,
      examsLimit: updated.examsLimit,
    };
  }
}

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
