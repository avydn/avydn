/* eslint-disable @typescript-eslint/require-await */
import { randomUUID } from 'node:crypto';
import type { ExamRecord, ExamStatus } from '../domain/exam';
import type {
  QuestionBankRecord,
  QuestionDifficulty,
  QuestionType,
} from '../domain/question';
import {
  questionMatchesAccess,
  type QuestionBankAccess,
} from '../domain/question-access';
import type {
  CreateExamRecordInput,
  ExamQuotaRecord,
  ExamQuotaRepository,
  ExamRepository,
  ListExamsQuery,
  UpdateExamRecordInput,
} from '../infrastructure/persistence/exam.repository';
import type {
  ListQuestionBankQuery,
  ListQuestionBankResult,
  QuestionBankRepository,
  RandomPickQuery,
} from '../infrastructure/persistence/question-bank.repository';

export class InMemoryQuestionBankRepository implements QuestionBankRepository {
  private items = new Map<string, QuestionBankRecord>();
  private examLinks = new Map<string, number>();

  seed(item: QuestionBankRecord): void {
    this.items.set(item.id, structuredClone(item));
  }

  setExamLinks(id: string, count: number): void {
    this.examLinks.set(id, count);
  }

  async list(query: ListQuestionBankQuery): Promise<ListQuestionBankResult> {
    let rows = [...this.items.values()].filter((item) =>
      questionMatchesAccess(item, query.access),
    );
    if (query.grade != null) rows = rows.filter((i) => i.grade === query.grade);
    if (query.subject) rows = rows.filter((i) => i.subject === query.subject);
    if (query.topic) rows = rows.filter((i) => i.topic === query.topic);
    if (query.difficulty) {
      rows = rows.filter((i) => i.difficulty === query.difficulty);
    }
    if (query.type) rows = rows.filter((i) => i.type === query.type);
    if (query.q) {
      const q = query.q.toLowerCase();
      rows = rows.filter(
        (i) =>
          i.stem.toLowerCase().includes(q) || i.topic.toLowerCase().includes(q),
      );
    }
    const total = rows.length;
    const start = (query.page - 1) * query.pageSize;
    return {
      items: rows
        .slice(start, start + query.pageSize)
        .map((i) => structuredClone(i)),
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
    const topics = new Set<string>();
    for (const item of this.items.values()) {
      if (!questionMatchesAccess(item, access)) continue;
      if (grade != null && item.grade !== grade) continue;
      if (subject && item.subject !== subject) continue;
      topics.add(item.topic);
    }
    return [...topics].sort();
  }

  async findById(id: string): Promise<QuestionBankRecord | null> {
    const item = this.items.get(id);
    return item ? structuredClone(item) : null;
  }

  async findByIds(
    ids: string[],
    access: QuestionBankAccess,
  ): Promise<QuestionBankRecord[]> {
    return ids
      .map((id) => this.items.get(id))
      .filter((item): item is QuestionBankRecord =>
        Boolean(item && questionMatchesAccess(item, access)),
      )
      .map((item) => structuredClone(item));
  }

  async pickRandom(query: RandomPickQuery): Promise<QuestionBankRecord[]> {
    let rows = [...this.items.values()].filter((item) =>
      questionMatchesAccess(item, query.access),
    );
    rows = rows.filter((i) => i.grade === query.grade);
    rows = rows.filter((i) => i.subject === query.subject);
    if (query.topic) rows = rows.filter((i) => i.topic === query.topic);
    if (query.difficulty) {
      rows = rows.filter((i) => i.difficulty === query.difficulty);
    }
    if (query.types?.length) {
      rows = rows.filter((i) => query.types!.includes(i.type));
    }
    return rows.slice(0, query.count).map((i) => structuredClone(i));
  }

  async create(item: QuestionBankRecord): Promise<QuestionBankRecord> {
    const now = item.createdAt ?? new Date();
    const record = { ...structuredClone(item), createdAt: now, updatedAt: now };
    this.items.set(record.id, record);
    return structuredClone(record);
  }

  async update(item: QuestionBankRecord): Promise<QuestionBankRecord> {
    const current = this.items.get(item.id);
    if (!current) throw new Error(`missing question ${item.id}`);
    const next = { ...structuredClone(item), updatedAt: new Date() };
    this.items.set(item.id, next);
    return structuredClone(next);
  }

  async delete(id: string): Promise<void> {
    this.items.delete(id);
  }

  async countExamLinks(id: string): Promise<number> {
    return this.examLinks.get(id) ?? 0;
  }
}

export class InMemoryExamRepository implements ExamRepository {
  private exams = new Map<string, ExamRecord>();
  private bank: InMemoryQuestionBankRepository;

  constructor(bank: InMemoryQuestionBankRepository) {
    this.bank = bank;
  }

  async create(input: CreateExamRecordInput): Promise<ExamRecord> {
    const now = new Date();
    const questions = [];
    for (const link of input.questions) {
      const found = await this.bank.findById(link.questionId);
      if (!found) throw new Error(`missing question ${link.questionId}`);
      questions.push({
        id: link.id,
        questionId: link.questionId,
        sortOrder: link.sortOrder,
        points: link.points,
        question: found,
      });
    }
    const record: ExamRecord = {
      id: input.id,
      creatorUserId: input.creatorUserId,
      ownerStudentId: input.ownerStudentId,
      title: input.title,
      grade: input.grade,
      subject: input.subject,
      topic: input.topic,
      difficulty: input.difficulty,
      status: input.status,
      questionCount: questions.length,
      includeAnswerKey: input.includeAnswerKey,
      access: input.access,
      durationMinutes: input.durationMinutes,
      createdAt: now,
      updatedAt: now,
      questions,
    };
    this.exams.set(record.id, record);
    return structuredClone(record);
  }

  async findById(id: string): Promise<ExamRecord | null> {
    const exam = this.exams.get(id);
    return exam ? structuredClone(exam) : null;
  }

  async findByIds(ids: string[]): Promise<ExamRecord[]> {
    return [...new Set(ids)]
      .map((id) => this.exams.get(id))
      .filter((exam): exam is ExamRecord => Boolean(exam))
      .map((exam) => structuredClone(exam));
  }

  async list(query: ListExamsQuery): Promise<ExamRecord[]> {
    return [...this.exams.values()]
      .filter((exam) => exam.creatorUserId === query.creatorUserId)
      .filter(
        (exam) =>
          query.ownerStudentId == null ||
          exam.ownerStudentId === query.ownerStudentId,
      )
      .filter((exam) => !query.status || exam.status === query.status)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((exam) => {
        const clone = structuredClone(exam);
        delete clone.questions;
        return clone;
      });
  }

  async listAvailableForStudent(
    studentId: string,
    grade: number | null,
  ): Promise<ExamRecord[]> {
    return [...this.exams.values()]
      .filter(
        (exam) =>
          exam.status === 'ready' &&
          exam.questionCount > 0 &&
          (exam.access === 'public' ||
            exam.ownerStudentId === studentId ||
            (exam.access === 'cohort' &&
              grade != null &&
              exam.grade === grade)),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((exam) => {
        const clone = structuredClone(exam);
        delete clone.questions;
        return clone;
      });
  }

  async update(id: string, input: UpdateExamRecordInput): Promise<ExamRecord> {
    const current = this.exams.get(id);
    if (!current) throw new Error(`missing exam ${id}`);
    const next: ExamRecord = { ...current, updatedAt: new Date() };
    if (input.title !== undefined) next.title = input.title;
    if (input.status !== undefined) next.status = input.status;
    if (input.includeAnswerKey !== undefined) {
      next.includeAnswerKey = input.includeAnswerKey;
    }
    this.exams.set(id, next);
    return structuredClone(next);
  }

  async delete(id: string): Promise<void> {
    this.exams.delete(id);
  }
}

export class InMemoryExamQuotaRepository implements ExamQuotaRepository {
  private rows = new Map<string, ExamQuotaRecord>();

  private key(userId: string, month: string) {
    return `${userId}:${month}`;
  }

  async get(userId: string, month: string): Promise<ExamQuotaRecord | null> {
    const row = this.rows.get(this.key(userId, month));
    return row ? structuredClone(row) : null;
  }

  async tryConsume(
    userId: string,
    month: string,
    limit: number,
  ): Promise<ExamQuotaRecord | null> {
    if (limit < 1) return null;
    const key = this.key(userId, month);
    const existing = this.rows.get(key);
    if (!existing) {
      const created = { userId, month, examsCreated: 1, examsLimit: limit };
      this.rows.set(key, created);
      return structuredClone(created);
    }
    // Same semantics as the SQL guard: compare against the incoming limit
    // and leave the row untouched when the cap is reached.
    if (existing.examsCreated >= limit) return null;
    existing.examsCreated += 1;
    existing.examsLimit = limit;
    return structuredClone(existing);
  }

  async release(userId: string, month: string): Promise<void> {
    const row = this.rows.get(this.key(userId, month));
    if (row && row.examsCreated > 0) row.examsCreated -= 1;
  }
}

export function makeQuestion(
  overrides: Partial<QuestionBankRecord> & {
    type?: QuestionType;
    difficulty?: QuestionDifficulty;
  } = {},
): QuestionBankRecord {
  const now = new Date('2026-08-25T10:00:00.000Z');
  return {
    id: randomUUID(),
    type: 'multiple_choice',
    difficulty: 'medium',
    grade: 9,
    subject: 'math',
    topic: 'معادله درجه دو',
    stem: 'سوال نمونه',
    choices: [
      { key: 'a', text: '۱' },
      { key: 'b', text: '۲' },
    ],
    correctKey: 'a',
    essayRubric: null,
    source: 'authored',
    year: null,
    isActive: true,
    ownerUserId: null,
    visibility: 'catalog',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export type { ExamStatus };
