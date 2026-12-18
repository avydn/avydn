import type { ExamAccess, ExamRecord, ExamStatus } from '../../domain/exam';
import type { QuestionDifficulty } from '../../domain/question';

export const EXAM_REPOSITORY = Symbol('EXAM_REPOSITORY');

export type CreateExamRecordInput = {
  id: string;
  creatorUserId: string;
  ownerStudentId: string | null;
  title: string;
  grade: number;
  subject: string;
  topic: string | null;
  difficulty: QuestionDifficulty | null;
  status: ExamStatus;
  includeAnswerKey: boolean;
  access: ExamAccess;
  durationMinutes: number | null;
  questions: Array<{
    id: string;
    questionId: string;
    sortOrder: number;
    points: number;
  }>;
};

export type ListExamsQuery = {
  creatorUserId: string;
  ownerStudentId?: string;
  status?: ExamStatus;
};

export type UpdateExamRecordInput = {
  title?: string;
  status?: ExamStatus;
  includeAnswerKey?: boolean;
};

export interface ExamRepository {
  create(input: CreateExamRecordInput): Promise<ExamRecord>;
  findById(id: string): Promise<ExamRecord | null>;
  /** Batch form of `findById` (#28): each found exam once, questions included. */
  findByIds(ids: string[]): Promise<ExamRecord[]>;
  list(query: ListExamsQuery): Promise<ExamRecord[]>;
  listAvailableForStudent(
    studentId: string,
    grade: number | null,
  ): Promise<ExamRecord[]>;
  update(id: string, input: UpdateExamRecordInput): Promise<ExamRecord>;
  delete(id: string): Promise<void>;
}

export const EXAM_QUOTA_REPOSITORY = Symbol('EXAM_QUOTA_REPOSITORY');

export type ExamQuotaRecord = {
  userId: string;
  month: string;
  examsCreated: number;
  examsLimit: number;
};

export interface ExamQuotaRepository {
  get(userId: string, month: string): Promise<ExamQuotaRecord | null>;
  /**
   * Atomically claims one unit for the month (#133). Returns the updated
   * record, or null when the cap is already reached (nothing was written).
   */
  tryConsume(
    userId: string,
    month: string,
    limit: number,
  ): Promise<ExamQuotaRecord | null>;
  /** Compensates a claim whose exam was not created (#133). */
  release(userId: string, month: string): Promise<void>;
}
