import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { ExamDomainError } from '../domain/exam.errors';
import type { AttemptBundle } from './submit-exam-attempt.use-case';
import { assertAttemptViewer } from './assert-attempt-viewer';
import {
  EXAM_ATTEMPT_REPOSITORY,
  type ExamAttemptRepository,
} from '../infrastructure/persistence/exam-attempt.repository';
import {
  EXAM_REPOSITORY,
  type ExamRepository,
} from '../infrastructure/persistence/exam.repository';

@Injectable()
export class GetExamAttemptUseCase {
  constructor(
    @Inject(EXAM_REPOSITORY) private readonly exams: ExamRepository,
    @Inject(EXAM_ATTEMPT_REPOSITORY)
    private readonly attempts: ExamAttemptRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(authUser: AuthUser, attemptId: string): Promise<AttemptBundle> {
    const attempt = await this.attempts.findById(attemptId);
    if (!attempt)
      throw new ExamDomainError('NOT_FOUND', 'تلاش آزمون یافت نشد.');
    await assertAttemptViewer(authUser, attempt.studentId, this.profiles);
    const exam = await this.exams.findById(attempt.examId);
    if (!exam) throw new ExamDomainError('NOT_FOUND', 'آزمون یافت نشد.');
    return { attempt, exam };
  }
}
