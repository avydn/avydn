/* eslint-disable @typescript-eslint/require-await */
import { randomUUID } from 'node:crypto';
import {
  assertAttemptInProgress,
  type ExamAttemptRecord,
} from '../domain/attempt';
import { ExamDomainError } from '../domain/exam.errors';
import type {
  CreateAttemptInput,
  ExamAttemptRepository,
  SaveAnswersInput,
  SubmitAttemptInput,
} from '../infrastructure/persistence/exam-attempt.repository';

export class InMemoryExamAttemptRepository implements ExamAttemptRepository {
  private attempts = new Map<string, ExamAttemptRecord>();

  seed(attempt: ExamAttemptRecord): void {
    this.attempts.set(attempt.id, structuredClone(attempt));
  }

  async findById(id: string): Promise<ExamAttemptRecord | null> {
    const attempt = this.attempts.get(id);
    return attempt ? structuredClone(attempt) : null;
  }

  async findActiveForStudent(
    examId: string,
    studentId: string,
  ): Promise<ExamAttemptRecord | null> {
    const found = [...this.attempts.values()].find(
      (attempt) =>
        attempt.examId === examId &&
        attempt.studentId === studentId &&
        attempt.status === 'in_progress',
    );
    return found ? structuredClone(found) : null;
  }

  async create(input: CreateAttemptInput): Promise<ExamAttemptRecord> {
    const now = input.startedAt;
    const record: ExamAttemptRecord = {
      id: input.id,
      examId: input.examId,
      studentId: input.studentId,
      status: 'in_progress',
      startedAt: now,
      submittedAt: null,
      gradedAt: null,
      durationSeconds: null,
      score: null,
      maxScore: input.maxScore,
      correctCount: 0,
      wrongCount: 0,
      blankCount: 0,
      createdAt: now,
      updatedAt: now,
      answers: [],
    };
    this.attempts.set(record.id, record);
    return structuredClone(record);
  }

  async saveAnswers(input: SaveAnswersInput): Promise<ExamAttemptRecord> {
    const attempt = this.attempts.get(input.attemptId);
    if (!attempt)
      throw new ExamDomainError('NOT_FOUND', 'تلاش آزمون یافت نشد.');
    // Mirror the Prisma transaction guard (#115): a late autosave must not
    // touch a submitted attempt's graded answers.
    assertAttemptInProgress(attempt);
    const answers = attempt.answers ?? [];
    for (const draft of input.answers) {
      const existing = answers.find(
        (item) => item.examQuestionId === draft.examQuestionId,
      );
      const selectedKey = draft.selectedKey?.trim() || null;
      const essayText = draft.essayText?.trim() || null;
      if (existing) {
        existing.selectedKey = selectedKey;
        existing.essayText = essayText;
        // Draft fields only: grading written by submit is never cleared.
        existing.updatedAt = input.now;
      } else {
        answers.push({
          id: randomUUID(),
          attemptId: attempt.id,
          examQuestionId: draft.examQuestionId,
          selectedKey,
          essayText,
          isCorrect: null,
          awardedPoints: null,
          grader: null,
          gradedAt: null,
          updatedAt: input.now,
        });
      }
    }
    attempt.answers = answers;
    attempt.updatedAt = input.now;
    return structuredClone(attempt);
  }

  async submit(input: SubmitAttemptInput): Promise<ExamAttemptRecord> {
    const attempt = this.attempts.get(input.attemptId);
    if (!attempt)
      throw new ExamDomainError('NOT_FOUND', 'تلاش آزمون یافت نشد.');
    if (attempt.status !== 'in_progress') return structuredClone(attempt);

    // Grade from the answers stored at claim time: no await separates the
    // status check from the writes, mirroring the Prisma transaction (#227).
    const graded = input.grade(attempt.answers ?? []);
    const answers = attempt.answers ?? [];
    for (const scored of graded.answers) {
      const answer = answers.find(
        (item) => item.examQuestionId === scored.examQuestionId,
      );
      const grading = {
        isCorrect: scored.isCorrect,
        awardedPoints: scored.awardedPoints,
        grader: scored.grader,
        gradedAt: scored.grader ? input.now : null,
        updatedAt: input.now,
      };
      if (answer) {
        Object.assign(answer, grading);
        continue;
      }
      // Mirror the Prisma upsert: an untouched question gets a blank row.
      answers.push({
        id: randomUUID(),
        attemptId: attempt.id,
        examQuestionId: scored.examQuestionId,
        selectedKey: null,
        essayText: null,
        ...grading,
      });
    }
    attempt.answers = answers;
    attempt.status = 'submitted';
    attempt.submittedAt = input.now;
    attempt.durationSeconds = input.durationSeconds;
    attempt.score = graded.score;
    attempt.maxScore = graded.maxScore;
    attempt.correctCount = graded.correctCount;
    attempt.wrongCount = graded.wrongCount;
    attempt.blankCount = graded.blankCount;
    attempt.updatedAt = input.now;
    return structuredClone(attempt);
  }

  async listForExam(examId: string): Promise<ExamAttemptRecord[]> {
    return [...this.attempts.values()]
      .filter((attempt) => attempt.examId === examId)
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
      .map((attempt) => structuredClone(attempt));
  }

  async listForExamPaged(
    examId: string,
    options: { skip: number; take: number },
  ): Promise<ExamAttemptRecord[]> {
    return [...this.attempts.values()]
      .filter((attempt) => attempt.examId === examId)
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
      .slice(options.skip, options.skip + options.take)
      .map((attempt) => structuredClone(attempt));
  }

  async countForExam(examId: string): Promise<number> {
    return [...this.attempts.values()].filter(
      (attempt) => attempt.examId === examId,
    ).length;
  }

  async listForStudent(
    studentId: string,
    from?: Date,
    to?: Date,
  ): Promise<ExamAttemptRecord[]> {
    return [...this.attempts.values()]
      .filter((attempt) => attempt.studentId === studentId)
      .filter((attempt) => !from || attempt.startedAt >= from)
      .filter((attempt) => !to || attempt.startedAt <= to)
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
      .map((attempt) => structuredClone(attempt));
  }

  async findRecentForStudent(
    studentId: string,
    limit = 20,
  ): Promise<ExamAttemptRecord[]> {
    return (await this.listForStudent(studentId)).slice(0, limit);
  }
}
