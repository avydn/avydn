import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import {
  compareTasks,
  type TaskKind,
  type TaskPriority,
  type TaskRecord,
  type TaskStatus,
} from '../domain/task';
import { buildTaskSummary, type TaskSummary } from '../domain/tracking';
import {
  TASK_REPOSITORY,
  type TaskRepository,
} from '../infrastructure/persistence/task.repository';
import { resolveTaskStudentId } from './resolve-student';

export type ListTasksResult = {
  studentId: string;
  items: TaskRecord[];
  summary: TaskSummary;
};

@Injectable()
export class ListTasksUseCase {
  constructor(
    @Inject(TASK_REPOSITORY)
    private readonly tasks: TaskRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(
    authUser: AuthUser,
    query: {
      studentId?: string;
      status?: TaskStatus;
      priority?: TaskPriority;
      kind?: TaskKind;
      from?: string;
      to?: string;
    },
  ): Promise<ListTasksResult> {
    const studentId = await resolveTaskStudentId(
      this.profiles,
      authUser,
      query.studentId,
    );
    const [items, allForSummary] = await Promise.all([
      this.tasks.list({
        studentId,
        status: query.status,
        priority: query.priority,
        kind: query.kind,
        from: query.from,
        to: query.to,
      }),
      this.tasks.list({ studentId }),
    ]);

    return {
      studentId,
      items: items.slice().sort(compareTasks),
      summary: buildTaskSummary(allForSummary),
    };
  }
}
