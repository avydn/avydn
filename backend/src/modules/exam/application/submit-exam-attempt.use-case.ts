import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import {
  attemptDurationSeconds,
  assertAttemptOwner,
  type ExamAttemptRecord,
} from '../domain/attempt';
import type { ExamRecord } from '../domain/exam';
import { ExamDomainError } from '../domain/exam.errors';
import { gradeAttempt } from '../domain/scoring';
import {
  EXAM_ATTEMPT_REPOSITORY,
  type ExamAttemptRepository,
} from '../infrastructure/persistence/exam-attempt.repository';
import {
  EXAM_REPOSITORY,
  type ExamRepository,
} from '../infrastructure/persistence/exam.repository';

export type AttemptBundle = {
  attempt: ExamAttemptRecord;
  exam: ExamRecord;
};

@Injectable()
export class SubmitExamAttemptUseCase {
  constructor(
    @Inject(EXAM_REPOSITORY) private readonly exams: ExamRepository,
    @Inject(EXAM_ATTEMPT_REPOSITORY)
    private readonly attempts: ExamAttemptRepository,
  ) {}

  async execute(authUser: AuthUser, attemptId: string): Promise<AttemptBundle> {
    const current = await this.attempts.findById(attemptId);
    if (!current)
      throw new ExamDomainError('NOT_FOUND', 'تلاش آزمون یافت نشد.');
    assertAttemptOwner(current, authUser.id);

    const exam = await this.exams.findById(current.examId);
    if (!exam) throw new ExamDomainError('NOT_FOUND', 'آزمون یافت نشد.');

    if (current.status !== 'in_progress') {
      return { attempt: current, exam };
    }

    const links = (exam.questions ?? [])
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder);

    // #226: a late submit is intentionally accepted. The deadline only guards
    // autosave writes (save-attempt-answers.use-case.ts); grading whatever was
    // stored keeps an expired tab from losing answers, and
    // attemptDurationSeconds still caps the recorded duration at the exam
    // limit (the real overrun is not persisted).
    const now = new Date();
    // Grading runs inside the submit transaction, after the attempt row is
    // claimed, against the answers persisted at that moment (#227): an
    // autosave that committed first is graded, a later one is rejected.
    const attempt = await this.attempts.submit({
      attemptId,
      now,
      durationSeconds: attemptDurationSeconds(
        current.startedAt,
        now,
        exam.durationMinutes,
      ),
      grade: (answers) =>
        gradeAttempt(
          links.map((link) => ({
            examQuestionId: link.id,
            sortOrder: link.sortOrder,
            type: link.question.type,
            points: link.points,
            topic: link.question.topic || 'سایر',
            correctKey: link.question.correctKey,
            choices: link.question.choices,
          })),
          answers.map((answer) => ({
            examQuestionId: answer.examQuestionId,
            selectedKey: answer.selectedKey,
            essayText: answer.essayText,
          })),
        ),
    });
    return { attempt, exam };
  }
}
