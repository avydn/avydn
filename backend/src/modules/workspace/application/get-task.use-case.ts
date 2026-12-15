import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { WorkspaceDomainError } from '../domain/workspace.errors';
import type { TaskRecord } from '../domain/task';
import {
  TASK_REPOSITORY,
  type TaskRepository,
} from '../infrastructure/persistence/task.repository';
import { assertCanAccessTask } from './resolve-student';

@Injectable()
export class GetTaskUseCase {
  constructor(
    @Inject(TASK_REPOSITORY)
    private readonly tasks: TaskRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(authUser: AuthUser, taskId: string): Promise<TaskRecord> {
    const task = await this.tasks.findById(taskId);
    if (!task) {
      throw new WorkspaceDomainError('NOT_FOUND', 'تسک پیدا نشد.');
    }
    await assertCanAccessTask(this.profiles, authUser, task.studentId);
    return task;
  }
}
