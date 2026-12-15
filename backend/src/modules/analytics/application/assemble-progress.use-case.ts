import { forwardRef, Inject, Injectable } from '@nestjs/common';
import { AiTutorFacade } from '../../ai-tutor/application/ai-tutor.facade';
import type { QuestionEventRecord } from '../../ai-tutor/infrastructure/persistence/conversation.repository';
import { ExamFacade } from '../../exam/application/exam.facade';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { ProfileDomainError } from '../../profile/domain/profile.errors';
import { AnalyticsDomainError } from '../domain/analytics.errors';
import {
  buildProgressDashboard,
  type ProgressDashboard,
} from '../domain/build-progress';
import { addDayKey, tehranDayKey } from '../domain/calendar';

@Injectable()
export class AssembleProgressUseCase {
  constructor(
    @Inject(forwardRef(() => AiTutorFacade))
    private readonly tutor: AiTutorFacade,
    private readonly profiles: ProfileFacade,
    private readonly exams: ExamFacade,
  ) {}

  async execute(
    studentId: string,
    now = new Date(),
  ): Promise<ProgressDashboard> {
    const snapshot = await this.profiles
      .studentSnapshot(studentId)
      .catch(rethrowProfileError);
    const since = new Date(
      `${addDayKey(tehranDayKey(now), -48)}T00:00:00.000Z`,
    );
    const cohortIds =
      snapshot.grade != null
        ? await this.profiles.listCohortStudentIds(
            snapshot.grade,
            snapshot.track,
            studentId,
          )
        : [];

    const [conversations, studentEvents, peerEvents] = await Promise.all([
      this.tutor.listProgressConversations(studentId),
      this.tutor.listQuestionEvents([studentId], since),
      cohortIds.length > 0
        ? this.tutor.listQuestionEvents(cohortIds, since)
        : Promise.resolve([] as QuestionEventRecord[]),
    ]);

    const peerEventsByStudent = new Map<string, QuestionEventRecord[]>();
    for (const id of cohortIds) {
      peerEventsByStudent.set(id, []);
    }
    for (const event of peerEvents) {
      const list = peerEventsByStudent.get(event.studentId) ?? [];
      list.push(event);
      peerEventsByStudent.set(event.studentId, list);
    }

    // Exam signals are additive; an exam-module failure keeps chat progress.
    const examPerformance = await this.exams
      .getStudentExamSignals(studentId, since)
      .catch(() => undefined);

    return buildProgressDashboard({
      studentId,
      fullName: snapshot.fullName,
      grade: snapshot.grade,
      inviteCode: snapshot.inviteCode,
      subjects: snapshot.subjects,
      conversations,
      studentEvents,
      peerEventsByStudent,
      cohortSize: cohortIds.length,
      now,
      examPerformance,
    });
  }
}

export function rethrowProfileError(error: unknown): never {
  if (error instanceof ProfileDomainError) {
    throw new AnalyticsDomainError(
      error.code === 'FORBIDDEN' ? 'FORBIDDEN' : 'NOT_FOUND',
      error.message,
    );
  }
  throw error;
}
