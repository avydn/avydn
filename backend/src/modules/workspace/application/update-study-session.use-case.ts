import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import {
  validateStudySession,
  type UpdateStudySessionInput,
} from '../domain/study-session';
import { WorkspaceDomainError } from '../domain/workspace.errors';
import {
  STUDY_SESSION_REPOSITORY,
  type StudySessionRepository,
} from '../infrastructure/persistence/study-session.repository';
import {
  TASK_REPOSITORY,
  type TaskRepository,
} from '../infrastructure/persistence/task.repository';
import { assertOwnedSession, overlapFor } from './study-access';
import type { StudySessionMutationResult } from './create-study-session.use-case';

@Injectable()
export class UpdateStudySessionUseCase {
  constructor(
    @Inject(STUDY_SESSION_REPOSITORY)
    private readonly sessions: StudySessionRepository,
    @Inject(TASK_REPOSITORY)
    private readonly tasks: TaskRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    id: string,
    input: UpdateStudySessionInput,
  ): Promise<StudySessionMutationResult> {
    const existing = assertOwnedSession(
      authUser,
      await this.sessions.findById(id),
    );

    const merged = {
      subject: input.subject ?? existing.subject,
      topic: input.topic !== undefined ? input.topic : existing.topic,
      taskId: input.taskId !== undefined ? input.taskId : existing.taskId,
      startedAt: input.startedAt ?? existing.startedAt.toISOString(),
      endedAt:
        input.endedAt !== undefined
          ? input.endedAt
          : (existing.endedAt?.toISOString() ?? null),
      durationMinutes:
        input.durationMinutes !== undefined
          ? input.durationMinutes
          : existing.durationMinutes,
      focusScore:
        input.focusScore !== undefined ? input.focusScore : existing.focusScore,
      source:
        input.source ??
        (existing.source === 'task' ? 'manual' : existing.source),
      note: input.note !== undefined ? input.note : existing.note,
    };
    const data = validateStudySession(merged);

    if (data.taskId && data.taskId !== existing.taskId) {
      const task = await this.tasks.findById(data.taskId);
      if (!task || task.studentId !== existing.studentId) {
        throw new WorkspaceDomainError(
          'VALIDATION',
          'تسک انتخاب‌شده معتبر نیست.',
        );
      }
    }

    const overlapWarning = await overlapFor(
      this.sessions,
      existing.studentId,
      data,
      id,
    );
    const session = await this.sessions.update(id, data);
    return { session, overlapWarning };
  }
}
