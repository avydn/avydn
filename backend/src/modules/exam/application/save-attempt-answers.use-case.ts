import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import {
  assertAnswerCount,
  assertAttemptInProgress,
  assertAttemptOwner,
  isAttemptExpired,
  type AnswerDraft,
} from '../domain/attempt';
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
export class SaveAttemptAnswersUseCase {
  constructor(
    @Inject(EXAM_REPOSITORY) private readonly exams: ExamRepository,
    @Inject(EXAM_ATTEMPT_REPOSITORY)
    private readonly attempts: ExamAttemptRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    attemptId: string,
    drafts: AnswerDraft[],
  ): Promise<{ answersSavedAt: string }> {
    assertAnswerCount(drafts);
    const attempt = await this.attempts.findById(attemptId);
    if (!attempt)
      throw new ExamDomainError('NOT_FOUND', 'تلاش آزمون یافت نشد.');
    assertAttemptOwner(attempt, authUser.id);
    assertAttemptInProgress(attempt);

    // An empty payload is a no-op (#111): a fresh attempt has no drafts yet,
    // and submit grades untouched questions itself. Never write for it.
    if (drafts.length === 0) {
      return { answersSavedAt: attempt.updatedAt.toISOString() };
    }

    const exam = await this.exams.findById(attempt.examId);
    if (!exam) throw new ExamDomainError('NOT_FOUND', 'آزمون یافت نشد.');

    // Server-side timed exams (#226): the exam duration plus a short grace
    // window is the deadline. Check it before validating or writing so an
    // expired tab cannot keep editing answers; untimed exams never expire.
    const now = new Date();
    if (isAttemptExpired(attempt, exam.durationMinutes, now)) {
      throw new ExamDomainError(
        'ATTEMPT_EXPIRED',
        'زمان این تلاش آزمون به پایان رسیده است.',
      );
    }

    const links = new Map(
      (exam.questions ?? []).map((link) => [link.id, link]),
    );
    for (const draft of drafts) {
      const link = links.get(draft.examQuestionId);
      if (!link) {
        throw new ExamDomainError(
          'VALIDATION',
          'سوال انتخاب\u200cشده به این آزمون تعلق ندارد.',
        );
      }
      if (link.question.type === 'multiple_choice' && draft.selectedKey) {
        const keys = new Set(
          (link.question.choices ?? []).map((choice) => choice.key),
        );
        if (!keys.has(draft.selectedKey)) {
          throw new ExamDomainError(
            'VALIDATION',
            'گزینه انتخاب\u200cشده معتبر نیست.',
          );
        }
      }
    }

    // The repository re-checks the attempt status inside the write
    // transaction (#115): if a submit commits after the check above, the late
    // autosave is rejected with ATTEMPT_SUBMITTED instead of clearing grades.
    const saved = await this.attempts.saveAnswers({
      attemptId,
      answers: drafts,
      now,
    });
    return { answersSavedAt: saved.updatedAt.toISOString() };
  }
}
