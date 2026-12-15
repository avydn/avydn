import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { dayKeyToDate } from '../domain/dates';
import {
  applyStatusChange,
  validateUpdateTask,
  type TaskRecord,
  type UpdateTaskInput,
} from '../domain/task';
import { WorkspaceDomainError } from '../domain/workspace.errors';
import {
  TASK_REPOSITORY,
  type TaskRepository,
} from '../infrastructure/persistence/task.repository';
import { assertCanAccessTask } from './resolve-student';

@Injectable()
export class UpdateTaskUseCase {
  constructor(
    @Inject(TASK_REPOSITORY)
    private readonly tasks: TaskRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(
    authUser: AuthUser,
    taskId: string,
    input: UpdateTaskInput,
  ): Promise<TaskRecord> {
    const current = await this.tasks.findById(taskId);
    if (!current) {
      throw new WorkspaceDomainError('NOT_FOUND', 'تسک پیدا نشد.');
    }
    await assertCanAccessTask(this.profiles, authUser, current.studentId);

    const valid = validateUpdateTask(input);
    if (Object.keys(valid).length === 0) {
      return current;
    }

    const statusPatch =
      valid.status !== undefined
        ? applyStatusChange(current, valid.status, new Date())
        : {};

    return this.tasks.update(taskId, {
      title: valid.title,
      description: valid.description,
      subject: valid.subject,
      dueDate: valid.dueDate ? dayKeyToDate(valid.dueDate) : undefined,
      estimatedMinutes: valid.estimatedMinutes,
      priority: valid.priority,
      kind: valid.kind,
      ...statusPatch,
    });
  }
}
