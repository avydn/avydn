import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import type { AnswerDraft, ExamAttemptRecord } from '../domain/attempt';
import type {
  CreateExamInput,
  ExamRecord,
  GenerateExamInput,
  UpdateExamInput,
} from '../domain/exam';
import type { ExamQuotaView } from '../domain/exam-quota';
import type {
  QuestionBankRecord,
  QuestionDraftInput,
} from '../domain/question';
import type { ListQuestionBankResult } from '../infrastructure/persistence/question-bank.repository';
import { ConsumeExamQuotaUseCase } from './consume-exam-quota';
import { CreateExamUseCase } from './create-exam.use-case';
import { ExportExamPdfUseCase } from './export-exam-pdf.use-case';
import {
  serializeAttemptView,
  serializeExamResult,
} from './serialize-exam-attempt';
import { GetExamAnalysisUseCase } from './get-exam-analysis.use-case';
import { GetExamAttemptUseCase } from './get-exam-attempt.use-case';
import {
  GetExamSignalsUseCase,
  type LastExamScoreView,
  type NextExamView,
  type StudentExamSignals,
} from './get-exam-signals.use-case';
import { GetExamResultUseCase } from './get-exam-result.use-case';
import { GetStudentExamAnalyticsUseCase } from './get-student-exam-analytics.use-case';
import { GenerateExamUseCase } from './generate-exam.use-case';
import {
  DeleteExamUseCase,
  GetExamUseCase,
  ListExamsUseCase,
  UpdateExamUseCase,
} from './list-exams.use-case';
import {
  ListExamAttemptsUseCase,
  type ExamAttemptList,
} from './list-exam-attempts.use-case';
import { SaveAttemptAnswersUseCase } from './save-attempt-answers.use-case';
import {
  StartExamAttemptUseCase,
  type StartAttemptResult,
} from './start-exam-attempt.use-case';
import {
  SubmitExamAttemptUseCase,
  type AttemptBundle,
} from './submit-exam-attempt.use-case';
import {
  ListQuestionBankUseCase,
  ListTopicsUseCase,
} from './list-question-bank.use-case';
import {
  CreateQuestionUseCase,
  DeleteQuestionUseCase,
  GetQuestionUseCase,
  UpdateQuestionUseCase,
} from './manage-question-bank.use-case';

@Injectable()
export class ExamFacade {
  constructor(
    private readonly listQuestionBankUseCase: ListQuestionBankUseCase,
    private readonly listTopicsUseCase: ListTopicsUseCase,
    private readonly createExamUseCase: CreateExamUseCase,
    private readonly generateExamUseCase: GenerateExamUseCase,
    private readonly listExamsUseCase: ListExamsUseCase,
    private readonly getExamUseCase: GetExamUseCase,
    private readonly updateExamUseCase: UpdateExamUseCase,
    private readonly deleteExamUseCase: DeleteExamUseCase,
    private readonly consumeExamQuotaUseCase: ConsumeExamQuotaUseCase,
    private readonly exportExamPdfUseCase: ExportExamPdfUseCase,
    private readonly createQuestionUseCase: CreateQuestionUseCase,
    private readonly getQuestionUseCase: GetQuestionUseCase,
    private readonly updateQuestionUseCase: UpdateQuestionUseCase,
    private readonly deleteQuestionUseCase: DeleteQuestionUseCase,
    private readonly startAttemptUseCase: StartExamAttemptUseCase,
    private readonly saveAnswersUseCase: SaveAttemptAnswersUseCase,
    private readonly submitAttemptUseCase: SubmitExamAttemptUseCase,
    private readonly getAttemptUseCase: GetExamAttemptUseCase,
    private readonly getResultUseCase: GetExamResultUseCase,
    private readonly listAttemptsUseCase: ListExamAttemptsUseCase,
    private readonly getAnalysisUseCase: GetExamAnalysisUseCase,
    private readonly getStudentAnalyticsUseCase: GetStudentExamAnalyticsUseCase,
    private readonly getExamSignalsUseCase: GetExamSignalsUseCase,
  ) {}

  listQuestionBank(
    authUser: AuthUser,
    query: {
      grade?: number;
      subject?: string;
      topic?: string;
      difficulty?: string;
      type?: string;
      q?: string;
      page?: number;
      pageSize?: number;
      scope?: string;
      includeInactive?: boolean;
    },
  ): Promise<ListQuestionBankResult> {
    return this.listQuestionBankUseCase.execute(authUser, query);
  }

  listTopics(
    authUser: AuthUser,
    grade?: number,
    subject?: string,
  ): Promise<string[]> {
    return this.listTopicsUseCase.execute(authUser, grade, subject);
  }

  createQuestion(
    authUser: AuthUser,
    input: QuestionDraftInput,
  ): Promise<QuestionBankRecord> {
    return this.createQuestionUseCase.execute(authUser, input);
  }

  getQuestion(authUser: AuthUser, id: string): Promise<QuestionBankRecord> {
    return this.getQuestionUseCase.execute(authUser, id);
  }

  updateQuestion(
    authUser: AuthUser,
    id: string,
    input: Partial<QuestionDraftInput>,
  ): Promise<QuestionBankRecord> {
    return this.updateQuestionUseCase.execute(authUser, id, input);
  }

  deleteQuestion(authUser: AuthUser, id: string): Promise<void> {
    return this.deleteQuestionUseCase.execute(authUser, id);
  }

  createExam(authUser: AuthUser, input: CreateExamInput): Promise<ExamRecord> {
    return this.createExamUseCase.execute(authUser, input);
  }

  generateExam(
    authUser: AuthUser,
    input: GenerateExamInput,
  ): Promise<ExamRecord> {
    return this.generateExamUseCase.execute(authUser, input);
  }

  listExams(
    authUser: AuthUser,
    query: { studentId?: string; status?: string },
  ): Promise<ExamRecord[]> {
    return this.listExamsUseCase.execute(authUser, query);
  }

  getExam(authUser: AuthUser, examId: string): Promise<ExamRecord> {
    return this.getExamUseCase.execute(authUser, examId);
  }

  updateExam(
    authUser: AuthUser,
    examId: string,
    input: UpdateExamInput,
  ): Promise<ExamRecord> {
    return this.updateExamUseCase.execute(authUser, examId, input);
  }

  deleteExam(authUser: AuthUser, examId: string): Promise<void> {
    return this.deleteExamUseCase.execute(authUser, examId);
  }

  getQuota(authUser: AuthUser): Promise<ExamQuotaView> {
    return this.consumeExamQuotaUseCase.getView(authUser);
  }

  exportPdf(authUser: AuthUser, examId: string): Promise<Buffer> {
    return this.exportExamPdfUseCase.execute(authUser, examId);
  }

  startAttempt(
    authUser: AuthUser,
    examId: string,
  ): Promise<StartAttemptResult> {
    return this.startAttemptUseCase.execute(authUser, examId);
  }

  saveAnswers(
    authUser: AuthUser,
    attemptId: string,
    answers: AnswerDraft[],
  ): Promise<{ answersSavedAt: string }> {
    return this.saveAnswersUseCase.execute(authUser, attemptId, answers);
  }

  async startAttemptView(authUser: AuthUser, examId: string) {
    const { attempt, created } = await this.startAttemptUseCase.execute(
      authUser,
      examId,
    );
    const exam = await this.getExamForAttempt(examId);
    return { view: serializeAttemptView(attempt, exam), created };
  }

  submitAttempt(authUser: AuthUser, attemptId: string): Promise<AttemptBundle> {
    return this.submitAttemptUseCase.execute(authUser, attemptId);
  }

  async submitAttemptView(authUser: AuthUser, attemptId: string) {
    const bundle = await this.submitAttemptUseCase.execute(authUser, attemptId);
    return serializeExamResult(bundle.attempt, bundle.exam);
  }

  async getAttemptView(authUser: AuthUser, attemptId: string) {
    const bundle = await this.getAttemptUseCase.execute(authUser, attemptId);
    return serializeAttemptView(bundle.attempt, bundle.exam);
  }

  async getResultView(authUser: AuthUser, attemptId: string) {
    const bundle = await this.getResultUseCase.execute(authUser, attemptId);
    return serializeExamResult(bundle.attempt, bundle.exam);
  }

  /** Internal read for serialization only — no ownership gate, no key leak. */
  private getExamForAttempt(examId: string) {
    return this.getExamSignalsUseCase.examById(examId);
  }

  listAttempts(
    authUser: AuthUser,
    examId: string,
    page?: number,
    pageSize?: number,
  ): Promise<ExamAttemptList> {
    return this.listAttemptsUseCase.execute(authUser, examId, page, pageSize);
  }

  getAnalysis(authUser: AuthUser, examId: string) {
    return this.getAnalysisUseCase.execute(authUser, examId);
  }

  getStudentAnalytics(
    authUser: AuthUser,
    params: { studentId?: string; from?: string; to?: string },
  ) {
    return this.getStudentAnalyticsUseCase.execute(authUser, params);
  }

  /** Additive cross-module signals; consumers isolate failures per widget. */
  getStudentExamSignals(
    studentId: string,
    since?: Date,
  ): Promise<StudentExamSignals> {
    return this.getExamSignalsUseCase.signals(studentId, since);
  }

  getRecentAttempts(studentId: string): Promise<ExamAttemptRecord[]> {
    return this.getExamSignalsUseCase.recent(studentId);
  }

  getNextExamForStudent(studentId: string): Promise<NextExamView | null> {
    return this.getExamSignalsUseCase.nextExam(studentId);
  }

  getLastExamScore(studentId: string): Promise<LastExamScoreView | null> {
    return this.getExamSignalsUseCase.lastScore(studentId);
  }

  listAvailableExams(authUser: AuthUser): Promise<ExamRecord[]> {
    return this.getExamSignalsUseCase.availableForStudent(authUser.id);
  }
}
