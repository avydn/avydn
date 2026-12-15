import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import {
  averagePercent,
  questionAnalysis,
  scoreDistribution,
  timeline,
  topicRates,
} from '../domain/analytics';
import { assertCanManageExamAttempts } from '../domain/exam-access';
import { ExamDomainError } from '../domain/exam.errors';
import {
  EXAM_ATTEMPT_REPOSITORY,
  type ExamAttemptRepository,
} from '../infrastructure/persistence/exam-attempt.repository';
import {
  EXAM_REPOSITORY,
  type ExamRepository,
} from '../infrastructure/persistence/exam.repository';

@Injectable()
export class GetExamAnalysisUseCase {
  constructor(
    @Inject(EXAM_REPOSITORY) private readonly exams: ExamRepository,
    @Inject(EXAM_ATTEMPT_REPOSITORY)
    private readonly attempts: ExamAttemptRepository,
  ) {}

  async execute(authUser: AuthUser, examId: string) {
    const exam = await this.exams.findById(examId);
    if (!exam) throw new ExamDomainError('NOT_FOUND', 'آزمون یافت نشد.');
    assertCanManageExamAttempts(authUser, exam);

    const all = await this.attempts.listForExam(examId);
    const attempts = all.filter((attempt) => attempt.status !== 'in_progress');
    const questions = exam.questions ?? [];

    return {
      exam: {
        id: exam.id,
        title: exam.title,
        questionCount: exam.questionCount,
        attemptCount: attempts.length,
        averagePercent: averagePercent(attempts),
      },
      scoreDistribution: scoreDistribution(attempts),
      questions: questionAnalysis(questions, attempts),
      topics: topicRates(questions, attempts),
      timeline: timeline(attempts),
    };
  }
}
