import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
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
    try {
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
    } catch (error) {
      // The partial unique index (exam_id, student_id) WHERE
      // status='in_progress' rejects a start that lost the insert race (#240):
      // the winner's row is committed by the time P2002 is raised. The use
      // case re-queries and returns that attempt instead of a second one.
      if (
        error instanceof PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ExamDomainError(
          'CONFLICT',
          'یک تلاش ناتمام برای این آزمون وجود دارد.',
        );
      }
      throw error;
    }
  }

  async saveAnswers(input: SaveAnswersInput): Promise<ExamAttemptRecord> {
    const attemptId = input.attemptId;
    const saved = await this.prisma.$transaction(async (tx) => {
      // The status check in the use case is only a snapshot: a submit may
      // commit between it and this write. The conditional update is both the
      // guard and the attempt-row lock (submit claims the same row first), so
      // under READ COMMITTED it re-evaluates the status once any in-flight
      // submit ends. A late autosave therefore never reaches the answers.
      const guarded = await tx.examAttempt.updateMany({
        where: { id: attemptId, status: 'in_progress' },
        data: { updatedAt: input.now },
      });
      if (guarded.count === 0) return null;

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
          // Draft fields only: grading written by submit is never cleared.
          update: {
            selectedKey,
            essayText,
            updatedAt: input.now,
          },
        });
      }
      return tx.examAttempt.findUnique({
        where: { id: attemptId },
        include: ATTEMPT_INCLUDE,
      });
    });
    if (!saved) {
      const current = await this.findById(attemptId);
      if (!current)
        throw new ExamDomainError('NOT_FOUND', 'تلاش آزمون یافت نشد.');
      throw new ExamDomainError(
        'ATTEMPT_SUBMITTED',
        'این تلاش آزمون ارسال شده و قابل ویرایش نیست.',
      );
    }
    return mapAttempt(saved);
  }

  async submit(input: SubmitAttemptInput): Promise<ExamAttemptRecord> {
    return this.prisma.$transaction(async (tx) => {
      // Claim the attempt before reading or grading: the same first lock as
      // saveAnswers (#115) serializes autosave and submit, and the conditional
      // status makes a concurrent second submit a no-op instead of a regrade.
      const claimed = await tx.examAttempt.updateMany({
        where: { id: input.attemptId, status: 'in_progress' },
        data: {
          status: 'submitted',
          submittedAt: input.now,
          durationSeconds: input.durationSeconds,
          updatedAt: input.now,
        },
      });
      if (claimed.count === 0) {
        const current = await tx.examAttempt.findUnique({
          where: { id: input.attemptId },
          include: ATTEMPT_INCLUDE,
        });
        if (!current) {
          throw new ExamDomainError('NOT_FOUND', 'تلاش آزمون یافت نشد.');
        }
        return mapAttempt(current);
      }

      // Read the answers only after the claim (#227): an autosave that
      // committed before the lock is visible here and gets graded; one that
      // arrives later is blocked on the same row and then rejected by its
      // status guard, so it can never desync a stored answer from its grade.
      const saved = await tx.examAnswer.findMany({
        where: { attemptId: input.attemptId },
      });
      const graded = input.grade(saved.map(mapAnswer));

      await tx.examAttempt.update({
        where: { id: input.attemptId },
        data: {
          score: graded.score.toFixed(2),
          maxScore: graded.maxScore,
          correctCount: graded.correctCount,
          wrongCount: graded.wrongCount,
          blankCount: graded.blankCount,
          updatedAt: input.now,
        },
      });

      for (const scored of graded.answers) {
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

      const updated = await tx.examAttempt.findUnique({
        where: { id: input.attemptId },
        include: ATTEMPT_INCLUDE,
      });
      if (!updated) {
        throw new ExamDomainError('NOT_FOUND', 'تلاش آزمون یافت نشد.');
      }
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
