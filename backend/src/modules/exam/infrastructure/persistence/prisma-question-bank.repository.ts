import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma-client/client';
import { PrismaService } from '../../../../prisma/prisma.service';
import type { QuestionBankAccess } from '../../domain/question-access';
import type {
  QuestionBankRecord,
  QuestionChoice,
  QuestionDifficulty,
  QuestionType,
  QuestionVisibility,
} from '../../domain/question';
import type {
  ListQuestionBankQuery,
  ListQuestionBankResult,
  QuestionBankRepository,
  RandomPickQuery,
} from './question-bank.repository';

@Injectable()
export class PrismaQuestionBankRepository implements QuestionBankRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListQuestionBankQuery): Promise<ListQuestionBankResult> {
    const where = this.buildWhere(query);
    const [total, rows] = await Promise.all([
      this.prisma.questionBankItem.count({ where }),
      this.prisma.questionBankItem.findMany({
        where,
        orderBy: [
          { grade: 'asc' },
          { subject: 'asc' },
          { topic: 'asc' },
          { createdAt: 'desc' },
        ],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    return {
      items: rows.map((row) => this.map(row)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async listTopics(
    access: QuestionBankAccess,
    grade?: number,
    subject?: string,
  ): Promise<string[]> {
    const rows = await this.prisma.questionBankItem.findMany({
      where: {
        AND: [
          accessWhere(access),
          grade != null ? { grade } : {},
          subject ? { subject } : {},
        ],
      },
      distinct: ['topic'],
      select: { topic: true },
      orderBy: { topic: 'asc' },
    });
    return rows.map((row) => row.topic);
  }

  async findById(id: string): Promise<QuestionBankRecord | null> {
    const row = await this.prisma.questionBankItem.findUnique({
      where: { id },
    });
    return row ? this.map(row) : null;
  }

  async findByIds(
    ids: string[],
    access: QuestionBankAccess,
  ): Promise<QuestionBankRecord[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.questionBankItem.findMany({
      where: { AND: [{ id: { in: ids } }, accessWhere(access)] },
    });
    const byId = new Map(rows.map((row) => [row.id, this.map(row)]));
    return ids
      .map((id) => byId.get(id))
      .filter((item): item is QuestionBankRecord => Boolean(item));
  }

  async pickRandom(query: RandomPickQuery): Promise<QuestionBankRecord[]> {
    const where: Prisma.QuestionBankItemWhereInput = {
      AND: [
        accessWhere(query.access),
        { grade: query.grade, subject: query.subject },
      ],
    };
    if (query.topic) {
      where.AND = [...asAnd(where), { topic: query.topic }];
    }
    if (query.difficulty) {
      where.AND = [...asAnd(where), { difficulty: query.difficulty }];
    }
    if (query.types?.length) {
      where.AND = [...asAnd(where), { type: { in: query.types } }];
    }

    const rows = await this.prisma.questionBankItem.findMany({ where });
    if (rows.length < query.count) {
      return rows.map((row) => this.map(row));
    }
    shuffleInPlace(rows);
    return rows.slice(0, query.count).map((row) => this.map(row));
  }

  async create(item: QuestionBankRecord): Promise<QuestionBankRecord> {
    const row = await this.prisma.questionBankItem.create({
      data: toRow(item),
    });
    return this.map(row);
  }

  async update(item: QuestionBankRecord): Promise<QuestionBankRecord> {
    const { id, ...data } = toRow(item);
    const row = await this.prisma.questionBankItem.update({
      where: { id },
      data,
    });
    return this.map(row);
  }

  async delete(id: string): Promise<void> {
    await this.prisma.questionBankItem.delete({ where: { id } });
  }

  async countExamLinks(id: string): Promise<number> {
    return this.prisma.examQuestion.count({ where: { questionId: id } });
  }

  private buildWhere(
    query: ListQuestionBankQuery,
  ): Prisma.QuestionBankItemWhereInput {
    const where: Prisma.QuestionBankItemWhereInput = {
      AND: [accessWhere(query.access)],
    };
    if (query.grade != null)
      where.AND = [...asAnd(where), { grade: query.grade }];
    if (query.subject)
      where.AND = [...asAnd(where), { subject: query.subject }];
    if (query.topic) where.AND = [...asAnd(where), { topic: query.topic }];
    if (query.difficulty) {
      where.AND = [...asAnd(where), { difficulty: query.difficulty }];
    }
    if (query.type) where.AND = [...asAnd(where), { type: query.type }];
    if (query.q) {
      where.AND = [
        ...asAnd(where),
        {
          OR: [
            { stem: { contains: query.q, mode: 'insensitive' } },
            { topic: { contains: query.q, mode: 'insensitive' } },
          ],
        },
      ];
    }
    return where;
  }

  private map(row: QuestionRow): QuestionBankRecord {
    return mapQuestionRow(row);
  }
}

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

export function mapQuestionRow(row: QuestionRow): QuestionBankRecord {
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

function toRow(item: QuestionBankRecord) {
  return {
    id: item.id,
    type: item.type,
    difficulty: item.difficulty,
    grade: item.grade,
    subject: item.subject,
    topic: item.topic,
    stem: item.stem,
    choicesJson: item.choices ?? Prisma.DbNull,
    correctKey: item.correctKey,
    essayRubric: item.essayRubric,
    source: item.source,
    year: item.year,
    isActive: item.isActive,
    ownerUserId: item.ownerUserId,
    visibility: item.visibility,
  };
}

function accessWhere(
  access: QuestionBankAccess,
): Prisma.QuestionBankItemWhereInput {
  const parts: Prisma.QuestionBankItemWhereInput[] = [];
  if (!access.includeInactive) parts.push({ isActive: true });

  if (access.mode === 'learner') {
    parts.push({ visibility: 'catalog' });
  } else if (access.mode === 'educator') {
    parts.push({
      OR: [
        { visibility: 'catalog' },
        { visibility: 'shared' },
        { ownerUserId: access.viewerUserId },
      ],
    });
  }

  if (access.scope === 'mine') {
    parts.push({ ownerUserId: access.viewerUserId });
  } else if (access.scope === 'shared') {
    parts.push({ visibility: 'shared' });
  } else if (access.scope === 'catalog') {
    parts.push({ visibility: 'catalog' });
  }

  if (parts.length === 0) return {};
  if (parts.length === 1) return parts[0] ?? {};
  return { AND: parts };
}

function asAnd(
  where: Prisma.QuestionBankItemWhereInput,
): Prisma.QuestionBankItemWhereInput[] {
  if (Array.isArray(where.AND)) return [...where.AND];
  if (where.AND) return [where.AND];
  return [];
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

function shuffleInPlace<T>(items: T[]): void {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = items[i];
    items[i] = items[j]!;
    items[j] = tmp;
  }
}
