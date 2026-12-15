import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ExamDomainError } from '../domain/exam.errors';
import { GetExamAttemptUseCase } from './get-exam-attempt.use-case';

@Injectable()
export class GetExamResultUseCase {
  constructor(private readonly getAttempt: GetExamAttemptUseCase) {}

  async execute(authUser: AuthUser, attemptId: string) {
    const bundle = await this.getAttempt.execute(authUser, attemptId);
    if (bundle.attempt.status === 'in_progress') {
      throw new ExamDomainError(
        'ATTEMPT_SUBMITTED',
        'نتیجه آزمون قبل از ارسال در دسترس نیست.',
      );
    }
    return bundle;
  }
}
