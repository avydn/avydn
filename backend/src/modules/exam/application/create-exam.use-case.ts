import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import {
  validateCreateExam,
  type CreateExamInput,
  type ExamRecord,
} from '../domain/exam';
import { ExamDomainError } from '../domain/exam.errors';
import {
  EXAM_REPOSITORY,
  type ExamRepository,
} from '../infrastructure/persistence/exam.repository';
import {
  QUESTION_BANK_REPOSITORY,
  type QuestionBankRepository,
} from '../infrastructure/persistence/question-bank.repository';
import { ConsumeExamQuotaUseCase } from './consume-exam-quota';
import { browseAccessFor } from '../domain/question-access';
import {
  assertCanIncludeAnswerKey,
  resolveExamOwner,
} from './resolve-exam-owner';

@Injectable()
export class CreateExamUseCase {
  constructor(
    @Inject(EXAM_REPOSITORY) private readonly exams: ExamRepository,
    @Inject(QUESTION_BANK_REPOSITORY)
    private readonly bank: QuestionBankRepository,
    private readonly profiles: ProfileFacade,
    private readonly quota: ConsumeExamQuotaUseCase,
  ) {}

  async execute(
    authUser: AuthUser,
    input: CreateExamInput,
  ): Promise<ExamRecord> {
    const valid = validateCreateExam(input);
    assertCanIncludeAnswerKey(authUser.role, valid.includeAnswerKey);
    const owner = await resolveExamOwner(
      this.profiles,
      authUser,
      input.studentId,
    );

    const questions = await this.bank.findByIds(
      valid.questionIds,
      browseAccessFor(authUser),
    );
    if (questions.length !== valid.questionIds.length) {
      throw new ExamDomainError(
        'VALIDATION',
        'برخی سوالات در بانک فعال پیدا نشدند.',
      );
    }

    return this.quota.runWithQuota(authUser, () =>
      this.exams.create({
        id: randomUUID(),
        creatorUserId: authUser.id,
        ownerStudentId: owner.ownerStudentId,
        title: valid.title,
        grade: valid.grade,
        subject: valid.subject,
        topic: valid.topic,
        difficulty: valid.difficulty,
        status: 'ready',
        includeAnswerKey: valid.includeAnswerKey,
        access: valid.access,
        durationMinutes: valid.durationMinutes,
        questions: valid.questionIds.map((questionId, index) => ({
          id: randomUUID(),
          questionId,
          sortOrder: index + 1,
          points: 1,
        })),
      }),
    );
  }
}
