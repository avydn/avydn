import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import {
  isExamStatus,
  type ExamRecord,
  type ExamStatus,
  type UpdateExamInput,
  validateUpdateExam,
} from '../domain/exam';
import { ExamDomainError } from '../domain/exam.errors';
import {
  EXAM_REPOSITORY,
  type ExamRepository,
} from '../infrastructure/persistence/exam.repository';
import {
  assertCanAccessExam,
  assertCanIncludeAnswerKey,
  canSeeAnswerKey,
  resolveExamOwner,
} from './resolve-exam-owner';

@Injectable()
export class ListExamsUseCase {
  constructor(
    @Inject(EXAM_REPOSITORY) private readonly exams: ExamRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(
    authUser: AuthUser,
    query: { studentId?: string; status?: string },
  ): Promise<ExamRecord[]> {
    let status: ExamStatus | undefined;
    if (query.status) {
      if (!isExamStatus(query.status)) {
        throw new ExamDomainError('VALIDATION', 'وضعیت آزمون معتبر نیست.');
      }
      status = query.status;
    }

    if (authUser.role === 'parent') {
      const owner = await resolveExamOwner(
        this.profiles,
        authUser,
        query.studentId,
      );
      return this.exams.list({
        creatorUserId: authUser.id,
        ownerStudentId: owner.ownerStudentId ?? undefined,
        status,
      });
    }

    if (authUser.role === 'student') {
      return this.exams.list({
        creatorUserId: authUser.id,
        status,
      });
    }

    return this.exams.list({
      creatorUserId: authUser.id,
      status,
    });
  }
}

@Injectable()
export class GetExamUseCase {
  constructor(
    @Inject(EXAM_REPOSITORY) private readonly exams: ExamRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(authUser: AuthUser, examId: string): Promise<ExamRecord> {
    const exam = await this.exams.findById(examId);
    if (!exam) {
      throw new ExamDomainError('NOT_FOUND', 'آزمون پیدا نشد.');
    }
    assertCanAccessExam(this.profiles, authUser, exam);

    // Defense in depth alongside `serializeQuestion` (#13): non-staff
    // callers never receive answer keys here, even when the exam was
    // created with `includeAnswerKey` (that flag governs only the PDF
    // answer sheet for staff-created exams — see #54 in
    // `ExportExamPdfUseCase`).
    if (!canSeeAnswerKey(authUser.role) && exam.questions) {
      return {
        ...exam,
        questions: exam.questions.map((link) => ({
          ...link,
          question: {
            ...link.question,
            correctKey: null,
            essayRubric: null,
          },
        })),
      };
    }

    return exam;
  }
}

@Injectable()
export class UpdateExamUseCase {
  constructor(
    @Inject(EXAM_REPOSITORY) private readonly exams: ExamRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(
    authUser: AuthUser,
    examId: string,
    input: UpdateExamInput,
  ): Promise<ExamRecord> {
    const exam = await this.exams.findById(examId);
    if (!exam) {
      throw new ExamDomainError('NOT_FOUND', 'آزمون پیدا نشد.');
    }
    if (exam.creatorUserId !== authUser.id) {
      throw new ExamDomainError(
        'FORBIDDEN',
        'فقط سازنده می‌تواند آزمون را ویرایش کند.',
      );
    }
    assertCanAccessExam(this.profiles, authUser, exam);
    const valid = validateUpdateExam(input);
    assertCanIncludeAnswerKey(authUser.role, valid.includeAnswerKey);
    return this.exams.update(examId, valid);
  }
}

@Injectable()
export class DeleteExamUseCase {
  constructor(
    @Inject(EXAM_REPOSITORY) private readonly exams: ExamRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(authUser: AuthUser, examId: string): Promise<void> {
    const exam = await this.exams.findById(examId);
    if (!exam) {
      throw new ExamDomainError('NOT_FOUND', 'آزمون پیدا نشد.');
    }
    if (exam.creatorUserId !== authUser.id) {
      throw new ExamDomainError(
        'FORBIDDEN',
        'فقط سازنده می‌تواند آزمون را حذف کند.',
      );
    }
    assertCanAccessExam(this.profiles, authUser, exam);
    await this.exams.delete(examId);
  }
}
