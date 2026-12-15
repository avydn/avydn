import type {
  TaskKind,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from '../../domain/task';

export const TASK_REPOSITORY = Symbol('TASK_REPOSITORY');

export type CreateTaskRecordInput = {
  id: string;
  studentId: string;
  createdByUserId: string;
  title: string;
  description: string | null;
  subject: string;
  dueDate: Date;
  estimatedMinutes: number;
  priority: TaskPriority;
  kind: TaskKind;
};

export type UpdateTaskRecordInput = {
  title?: string;
  description?: string | null;
  subject?: string;
  dueDate?: Date;
  estimatedMinutes?: number;
  priority?: TaskPriority;
  status?: TaskStatus;
  kind?: TaskKind;
  completedAt?: Date | null;
};

export type ListTasksQuery = {
  studentId: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  kind?: TaskKind;
  from?: string;
  to?: string;
};

export interface TaskRepository {
  create(input: CreateTaskRecordInput): Promise<TaskRecord>;
  findById(id: string): Promise<TaskRecord | null>;
  list(query: ListTasksQuery): Promise<TaskRecord[]>;
  update(id: string, input: UpdateTaskRecordInput): Promise<TaskRecord>;
  delete(id: string): Promise<void>;
}
