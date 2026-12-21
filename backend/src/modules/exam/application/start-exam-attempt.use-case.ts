import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { assertCanTakeExam } from '../domain/exam-access';
import type { ExamAttemptRecord } from '../domain/attempt';
import { ExamDomainError } from '../domain/exam.errors';
import {
  EXAM_ATTEMPT_REPOSITORY,
  type ExamAttemptRepository,
} from '../infrastructure/persistence/exam-attempt.repository';
import {
  EXAM_REPOSITORY,
  type ExamRepository,
} from '../infrastructure/persistence/exam.repository';
import { rethrowProfileError } from './resolve-exam-owner';

export type StartAttemptResult = {
  attempt: ExamAttemptRecord;
  created: boolean;
};

@Injectable()
export class StartExamAttemptUseCase {
  constructor(
    @Inject(EXAM_REPOSITORY) private readonly exams: ExamRepository,
    @Inject(EXAM_ATTEMPT_REPOSITORY)
    private readonly attempts: ExamAttemptRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(
    authUser: AuthUser,
    examId: string,
  ): Promise<StartAttemptResult> {
    if (authUser.role !== 'student') {
      throw new ExamDomainError(
        'FORBIDDEN',
        'شرکت در آزمون فقط برای دانش\u200cآموزان مجاز است.',
      );
    }
    const exam = await this.exams.findById(examId);
    if (!exam) throw new ExamDomainError('NOT_FOUND', 'آزمون یافت نشد.');

    const active = await this.attempts.findActiveForStudent(
      examId,
      authUser.id,
    );
    if (active) return { attempt: active, created: false };

    const student = await this.profiles
      .studentSnapshot(authUser.id)
      .catch(rethrowProfileError);
    const intended = exam.ownerStudentId
      ? await this.profiles
          .studentSnapshot(exam.ownerStudentId)
          .catch(() => null)
      : null;

    assertCanTakeExam({
      authUser,
      exam,
      student: { grade: student.grade, track: student.track },
      intendedStudent: intended
        ? { grade: intended.grade, track: intended.track }
        : null,
    });

    const maxScore = (exam.questions ?? []).reduce(
      (sum, link) => sum + link.points,
      0,
    );
    try {
      const attempt = await this.attempts.create({
        id: randomUUID(),
        examId,
        studentId: authUser.id,
        startedAt: new Date(),
        maxScore,
      });
      return { attempt, created: true };
    } catch (error) {
      // A concurrent start committed between the pre-check and the insert and
      // the partial unique index rejected ours (#240): reuse the winner.
      if (error instanceof ExamDomainError && error.code === 'CONFLICT') {
        const existing = await this.attempts.findActiveForStudent(
          examId,
          authUser.id,
        );
        if (existing) return { attempt: existing, created: false };
      }
      throw error;
    }
  }
}
