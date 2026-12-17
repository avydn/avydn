import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import {
  type ExamAnswerRecord,
  type ExamAttemptRecord,
} from '../../domain/attempt';
import { ExamDomainError } from '../../domain/exam.errors';
import { round2 } from '../../domain/scoring';
import type {
  CreateAttemptInput,
  ExamAttemptRepository,
  SaveAnswersInput,
  SubmitAttemptInput,
} from './exam-attempt.repository';

type DecimalValue = number | string | { toNumber(): number } | null;

type AnswerRow = {
  id: string;
  attemptId: string;
  examQuestionId: string;
  selectedKey: string | null;
  essayText: string | null;
  isCorrect: boolean | null;
  awardedPoints: DecimalValue;
  grader: string | null;
  gradedAt: Date | null;
  updatedAt: Date;
};

type AttemptRow = {
  id: string;
  examId: string;
  studentId: string;
  status: ExamAttemptRecord['status'];
  startedAt: Date;
  submittedAt: Date | null;
  gradedAt: Date | null;
  durationSeconds: number | null;
  score: DecimalValue;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  createdAt: Date;
  updatedAt: Date;
  answers: AnswerRow[];
};

const ATTEMPT_INCLUDE = { answers: { orderBy: { updatedAt: 'asc' as const } } };

function toNumber(value: DecimalValue): number | null {
  if (value == null) return null;
  if (typeof value === 'number') return round2(value);
  if (typeof value === 'string') return round2(Number(value));
  if (typeof value === 'object' && typeof value.toNumber === 'function') {
    return round2(value.toNumber());
  }
  return null;
}

function mapAnswer(row: AnswerRow): ExamAnswerRecord {
  return {
    id: row.id,
    attemptId: row.attemptId,
    examQuestionId: row.examQuestionId,
    selectedKey: row.selectedKey,
    essayText: row.essayText,
    isCorrect: row.isCorrect,
    awardedPoints: toNumber(row.awardedPoints),
    grader: row.grader as ExamAnswerRecord['grader'],
    gradedAt: row.gradedAt,
    updatedAt: row.updatedAt,
  };
}

function mapAttempt(row: AttemptRow): ExamAttemptRecord {
  return {
    id: row.id,
    examId: row.examId,
    studentId: row.studentId,
    status: row.status,
    startedAt: row.startedAt,
    submittedAt: row.submittedAt,
    gradedAt: row.gradedAt,
    durationSeconds: row.durationSeconds,
    score: toNumber(row.score),
    maxScore: row.maxScore,
    correctCount: row.correctCount,
    wrongCount: row.wrongCount,
    blankCount: row.blankCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    answers: row.answers.map(mapAnswer),
  };
}

@Injectable()
export class PrismaExamAttemptRepository implements ExamAttemptRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<ExamAttemptRecord | null> {
    const row = await this.prisma.examAttempt.findUnique({
      where: { id },
      include: ATTEMPT_INCLUDE,
    });
    return row ? mapAttempt(row) : null;
  }

  async findActiveForStudent(
    examId: string,
    studentId: string,
  ): Promise<ExamAttemptRecord | null> {
    const row = await this.prisma.examAttempt.findFirst({
      where: { examId, studentId, status: 'in_progress' },
      orderBy: { startedAt: 'desc' },
      include: ATTEMPT_INCLUDE,
    });
    return row ? mapAttempt(row) : null;
  }

  async create(input: CreateAttemptInput): Promise<ExamAttemptRecord> {
    const row = await this.prisma.examAttempt.create({
      data: {
        id: input.id,
        examId: input.examId,
        studentId: input.studentId,
        status: 'in_progress',
        startedAt: input.startedAt,
        maxScore: input.maxScore,
      },
      include: ATTEMPT_INCLUDE,
    });
    return mapAttempt(row);
  }

  async saveAnswers(input: SaveAnswersInput): Promise<ExamAttemptRecord> {
    const attemptId = input.attemptId;
    await this.prisma.$transaction(async (tx) => {
      for (const draft of input.answers) {
        const selectedKey = draft.selectedKey?.trim() || null;
        const essayText = draft.essayText?.trim() || null;
        await tx.examAnswer.upsert({
          where: {
            attemptId_examQuestionId: {
              attemptId,
              examQuestionId: draft.examQuestionId,
            },
          },
          create: {
            id: randomUUID(),
            attemptId,
            examQuestionId: draft.examQuestionId,
            selectedKey,
            essayText,
            updatedAt: input.now,
          },
          update: {
            selectedKey,
            essayText,
            isCorrect: null,
            awardedPoints: null,
            grader: null,
            gradedAt: null,
            updatedAt: input.now,
          },
        });
      }
      // @updatedAt only moves when the attempt row itself is written.
      await tx.examAttempt.update({
        where: { id: attemptId },
        data: { updatedAt: input.now },
      });
    });
    const saved = await this.findById(attemptId);
    if (!saved) throw new ExamDomainError('NOT_FOUND', 'تلاش آزمون یافت نشد.');
    return saved;
  }

  async submit(input: SubmitAttemptInput): Promise<ExamAttemptRecord> {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.examAttempt.findUnique({
        where: { id: input.attemptId },
        include: ATTEMPT_INCLUDE,
      });
      if (!current) {
        throw new ExamDomainError('NOT_FOUND', 'تلاش آزمون یافت نشد.');
      }
      if (current.status !== 'in_progress') {
        return mapAttempt(current);
      }

      for (const scored of input.answers) {
        // An untouched question has no answer row yet (answers are only
        // autosaved once the student interacts). Upsert so submit grades it
        // blank instead of failing on a missing row (#109); the update branch
        // only carries grading fields so a saved selection is never lost.
        const grading = {
          isCorrect: scored.isCorrect,
          awardedPoints:
            scored.awardedPoints == null
              ? null
              : scored.awardedPoints.toFixed(2),
          grader: scored.grader,
          gradedAt: scored.grader ? input.now : null,
          updatedAt: input.now,
        };
        await tx.examAnswer.upsert({
          where: {
            attemptId_examQuestionId: {
              attemptId: input.attemptId,
              examQuestionId: scored.examQuestionId,
            },
          },
          create: {
            id: randomUUID(),
            attemptId: input.attemptId,
            examQuestionId: scored.examQuestionId,
            selectedKey: null,
            essayText: null,
            ...grading,
          },
          update: grading,
        });
      }

      const updated = await tx.examAttempt.update({
        where: { id: input.attemptId },
        data: {
          status: 'submitted',
          submittedAt: input.now,
          durationSeconds: input.durationSeconds,
          score: input.score.toFixed(2),
          maxScore: input.maxScore,
          correctCount: input.correctCount,
          wrongCount: input.wrongCount,
          blankCount: input.blankCount,
          updatedAt: input.now,
        },
        include: ATTEMPT_INCLUDE,
      });
      return mapAttempt(updated);
    });
  }

  async listForExam(examId: string): Promise<ExamAttemptRecord[]> {
    const rows = await this.prisma.examAttempt.findMany({
      where: { examId },
      orderBy: { startedAt: 'desc' },
      include: ATTEMPT_INCLUDE,
    });
    return rows.map((row) => mapAttempt(row));
  }

  async listForExamPaged(
    examId: string,
    options: { skip: number; take: number },
  ): Promise<ExamAttemptRecord[]> {
    const rows = await this.prisma.examAttempt.findMany({
      where: { examId },
      orderBy: { startedAt: 'desc' },
      skip: options.skip,
      take: options.take,
      include: ATTEMPT_INCLUDE,
    });
    return rows.map((row) => mapAttempt(row));
  }

  async countForExam(examId: string): Promise<number> {
    return this.prisma.examAttempt.count({ where: { examId } });
  }

  async listForStudent(
    studentId: string,
    from?: Date,
    to?: Date,
  ): Promise<ExamAttemptRecord[]> {
    const rows = await this.prisma.examAttempt.findMany({
      where: {
        studentId,
        ...(from || to
          ? {
              startedAt: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {}),
      },
      orderBy: { startedAt: 'desc' },
      include: ATTEMPT_INCLUDE,
    });
    return rows.map((row) => mapAttempt(row));
  }

  async findRecentForStudent(
    studentId: string,
    limit = 20,
  ): Promise<ExamAttemptRecord[]> {
    const rows = await this.prisma.examAttempt.findMany({
      where: { studentId },
      orderBy: { startedAt: 'desc' },
      take: limit,
    });
    return rows.map((row) => mapAttempt({ ...row, answers: [] }));
  }
}
