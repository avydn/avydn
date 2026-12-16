import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { attemptPercent } from '../domain/analytics';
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

export type ExamParticipantView = {
  attemptId: string;
  studentId: string;
  studentName: string;
  status: string;
  score: number | null;
  maxScore: number;
  percent: number;
  submittedAt: string | null;
  durationSeconds: number | null;
};

export type ExamAttemptList = {
  items: ExamParticipantView[];
  page: number;
  pageSize: number;
  total: number;
};

export function normalizePage(page?: number, pageSize?: number) {
  const safePage = Number.isInteger(page) && (page ?? 0) > 0 ? page! : 1;
  const safeSize =
    Number.isInteger(pageSize) && (pageSize ?? 0) > 0
      ? Math.min(pageSize!, 50)
      : 20;
  return { page: safePage, pageSize: safeSize };
}

@Injectable()
export class ListExamAttemptsUseCase {
  constructor(
    @Inject(EXAM_REPOSITORY) private readonly exams: ExamRepository,
    @Inject(EXAM_ATTEMPT_REPOSITORY)
    private readonly attempts: ExamAttemptRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(
    authUser: AuthUser,
    examId: string,
    page = 1,
    pageSize = 20,
  ): Promise<ExamAttemptList> {
    const exam = await this.exams.findById(examId);
    if (!exam) throw new ExamDomainError('NOT_FOUND', 'آزمون یافت نشد.');
    assertCanManageExamAttempts(authUser, exam);

    const { page: safePage, pageSize: safeSize } = normalizePage(
      page,
      pageSize,
    );
    // Paginated at the repository (#28): only one page of rows is read,
    // and `total` comes from a count — never from loading every attempt.
    const skip = (safePage - 1) * safeSize;
    const [slice, total] = await Promise.all([
      this.attempts.listForExamPaged(examId, { skip, take: safeSize }),
      this.attempts.countForExam(examId),
    ]);

    // One batch snapshot query for the whole page (#28). A failed batch
    // degrades to the same fallback name the per-row catch produced.
    const pageStudentIds = [
      ...new Set(slice.map((attempt) => attempt.studentId)),
    ];
    let snapshots: Awaited<ReturnType<ProfileFacade['studentSnapshots']>> =
      new Map();
    if (pageStudentIds.length > 0) {
      snapshots = await this.profiles
        .studentSnapshots(pageStudentIds)
        .catch(() => new Map());
    }

    const items = slice.map((attempt) => ({
      attemptId: attempt.id,
      studentId: attempt.studentId,
      studentName:
        snapshots.get(attempt.studentId)?.fullName?.trim() || 'دانش\u200cآموز',
      status: attempt.status,
      score: attempt.score,
      maxScore: attempt.maxScore,
      percent: attemptPercent(attempt),
      submittedAt: attempt.submittedAt?.toISOString() ?? null,
      durationSeconds: attempt.durationSeconds,
    }));
    return { items, page: safePage, pageSize: safeSize, total };
  }
}
