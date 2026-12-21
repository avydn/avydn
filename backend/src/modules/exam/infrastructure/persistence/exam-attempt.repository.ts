import type {
  AnswerDraft,
  ExamAnswerRecord,
  ExamAttemptRecord,
} from '../../domain/attempt';
import type { ScoringResult } from '../../domain/scoring';

export const EXAM_ATTEMPT_REPOSITORY = Symbol('EXAM_ATTEMPT_REPOSITORY');

export type CreateAttemptInput = {
  id: string;
  examId: string;
  studentId: string;
  startedAt: Date;
  maxScore: number;
};

export type SaveAnswersInput = {
  attemptId: string;
  answers: AnswerDraft[];
  now: Date;
};

/**
 * Pure grading callback. It receives the answers persisted at the moment the
 * submit claim succeeds, so a concurrent autosave is either included or
 * rejected, never half-graded (#227).
 */
export type GradeSavedAnswers = (answers: ExamAnswerRecord[]) => ScoringResult;

export type SubmitAttemptInput = {
  attemptId: string;
  now: Date;
  durationSeconds: number;
  grade: GradeSavedAnswers;
};

export interface ExamAttemptRepository {
  findById(id: string): Promise<ExamAttemptRecord | null>;
  findActiveForStudent(
    examId: string,
    studentId: string,
  ): Promise<ExamAttemptRecord | null>;
  create(input: CreateAttemptInput): Promise<ExamAttemptRecord>;
  /**
   * Writes drafts only while the attempt is in progress: the status is
   * re-checked inside the write transaction, so a late autosave that raced a
   * submit is rejected with ATTEMPT_SUBMITTED (NOT_FOUND if it vanished) and
   * never clears graded answers (#115).
   */
  saveAnswers(input: SaveAnswersInput): Promise<ExamAttemptRecord>;
  /**
   * Idempotent: an already submitted attempt is returned unchanged. The claim,
   * the answer read and `grade` run in one transaction, so grading always
   * matches the answers stored when the claim succeeded (#227).
   */
  submit(input: SubmitAttemptInput): Promise<ExamAttemptRecord>;
  listForExam(examId: string): Promise<ExamAttemptRecord[]>;
  /** One page of `listForExam` ordering at the repository (#28). */
  listForExamPaged(
    examId: string,
    options: { skip: number; take: number },
  ): Promise<ExamAttemptRecord[]>;
  countForExam(examId: string): Promise<number>;
  listForStudent(
    studentId: string,
    from?: Date,
    to?: Date,
  ): Promise<ExamAttemptRecord[]>;
  findRecentForStudent(
    studentId: string,
    limit?: number,
  ): Promise<ExamAttemptRecord[]>;
}
