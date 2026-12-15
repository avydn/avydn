import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import {
  validateStudySession,
  type CreateStudySessionInput,
  type StudySessionRecord,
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
import { assertStudyStudent, overlapFor } from './study-access';

export type StudySessionMutationResult = {
  session: StudySessionRecord;
  overlapWarning: boolean;
};

@Injectable()
export class CreateStudySessionUseCase {
  constructor(
    @Inject(STUDY_SESSION_REPOSITORY)
    private readonly sessions: StudySessionRepository,
    @Inject(TASK_REPOSITORY)
    private readonly tasks: TaskRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    input: CreateStudySessionInput,
  ): Promise<StudySessionMutationResult> {
    const studentId = assertStudyStudent(authUser);
    const data = validateStudySession(input);

    if (data.taskId) {
      const task = await this.tasks.findById(data.taskId);
      if (!task || task.studentId !== studentId) {
        throw new WorkspaceDomainError(
          'VALIDATION',
          'تسک انتخاب‌شده معتبر نیست.',
        );
      }
    }

    const overlapWarning = await overlapFor(this.sessions, studentId, data);
    const session = await this.sessions.create({
      id: randomUUID(),
      studentId,
      ...data,
    });
    return { session, overlapWarning };
  }
}
