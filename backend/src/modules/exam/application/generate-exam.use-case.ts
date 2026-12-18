import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import {
  validateGenerateExam,
  type ExamRecord,
  type GenerateExamInput,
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
export class GenerateExamUseCase {
  constructor(
    @Inject(EXAM_REPOSITORY) private readonly exams: ExamRepository,
    @Inject(QUESTION_BANK_REPOSITORY)
    private readonly bank: QuestionBankRepository,
    private readonly profiles: ProfileFacade,
    private readonly quota: ConsumeExamQuotaUseCase,
  ) {}

  async execute(
    authUser: AuthUser,
    input: GenerateExamInput,
  ): Promise<ExamRecord> {
    const valid = validateGenerateExam(input);
    assertCanIncludeAnswerKey(authUser.role, valid.includeAnswerKey);
    const owner = await resolveExamOwner(
      this.profiles,
      authUser,
      input.studentId,
    );

    const picked = await this.bank.pickRandom({
      grade: valid.grade,
      subject: valid.subject,
      topic: valid.topic,
      difficulty: valid.difficulty,
      types: valid.types,
      count: valid.count,
      access: browseAccessFor(authUser),
    });

    if (picked.length < valid.count) {
      throw new ExamDomainError(
        'VALIDATION',
        `فقط ${picked.length} سوال با این فیلتر در بانک موجود است (درخواست: ${valid.count}).`,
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
        questions: picked.map((question, index) => ({
          id: randomUUID(),
          questionId: question.id,
          sortOrder: index + 1,
          points: 1,
        })),
      }),
    );
  }
}
