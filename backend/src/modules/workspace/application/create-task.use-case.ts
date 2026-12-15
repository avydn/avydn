import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { dayKeyToDate } from '../domain/dates';
import {
  validateCreateTask,
  type CreateTaskInput,
  type TaskRecord,
} from '../domain/task';
import {
  TASK_REPOSITORY,
  type TaskRepository,
} from '../infrastructure/persistence/task.repository';
import { resolveTaskStudentId } from './resolve-student';

@Injectable()
export class CreateTaskUseCase {
  constructor(
    @Inject(TASK_REPOSITORY)
    private readonly tasks: TaskRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(
    authUser: AuthUser,
    input: CreateTaskInput & { studentId?: string },
  ): Promise<TaskRecord> {
    const studentId = await resolveTaskStudentId(
      this.profiles,
      authUser,
      input.studentId,
    );
    const valid = validateCreateTask(input);
    return this.tasks.create({
      id: randomUUID(),
      studentId,
      createdByUserId: authUser.id,
      title: valid.title,
      description: valid.description,
      subject: valid.subject,
      dueDate: dayKeyToDate(valid.dueDate),
      estimatedMinutes: valid.estimatedMinutes,
      priority: valid.priority,
      kind: valid.kind,
    });
  }
}
