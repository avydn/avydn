/* eslint-disable @typescript-eslint/require-await */
import { randomUUID } from 'node:crypto';
import { compareTasks, type TaskRecord } from '../domain/task';
import { dayKeyToDate } from '../domain/dates';
import type {
  CreateTaskRecordInput,
  ListTasksQuery,
  TaskRepository,
  UpdateTaskRecordInput,
} from '../infrastructure/persistence/task.repository';

export class InMemoryTaskRepository implements TaskRepository {
  private tasks = new Map<string, TaskRecord>();

  seed(task: TaskRecord): void {
    this.tasks.set(task.id, structuredClone(task));
  }

  async create(input: CreateTaskRecordInput): Promise<TaskRecord> {
    const now = new Date();
    const record: TaskRecord = {
      id: input.id,
      studentId: input.studentId,
      createdByUserId: input.createdByUserId,
      title: input.title,
      description: input.description,
      subject: input.subject,
      dueDate: input.dueDate,
      estimatedMinutes: input.estimatedMinutes,
      priority: input.priority,
      status: 'todo',
      kind: input.kind,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.tasks.set(record.id, record);
    return structuredClone(record);
  }

  async findById(id: string): Promise<TaskRecord | null> {
    const task = this.tasks.get(id);
    return task ? structuredClone(task) : null;
  }

  async list(query: ListTasksQuery): Promise<TaskRecord[]> {
    const from = query.from ? dayKeyToDate(query.from).getTime() : null;
    const to = query.to ? dayKeyToDate(query.to).getTime() : null;
    return [...this.tasks.values()]
      .filter((task) => task.studentId === query.studentId)
      .filter((task) => !query.status || task.status === query.status)
      .filter((task) => !query.priority || task.priority === query.priority)
      .filter((task) => !query.kind || task.kind === query.kind)
      .filter((task) => {
        const due = task.dueDate.getTime();
        if (from != null && due < from) return false;
        if (to != null && due > to) return false;
        return true;
      })
      .sort(compareTasks)
      .map((task) => structuredClone(task));
  }

  async update(id: string, input: UpdateTaskRecordInput): Promise<TaskRecord> {
    const current = this.tasks.get(id);
    if (!current) throw new Error(`missing task ${id}`);
    const next: TaskRecord = { ...current, updatedAt: new Date() };
    if (input.title !== undefined) next.title = input.title;
    if (input.description !== undefined) next.description = input.description;
    if (input.subject !== undefined) next.subject = input.subject;
    if (input.dueDate !== undefined) next.dueDate = input.dueDate;
    if (input.estimatedMinutes !== undefined) {
      next.estimatedMinutes = input.estimatedMinutes;
    }
    if (input.priority !== undefined) next.priority = input.priority;
    if (input.status !== undefined) next.status = input.status;
    if (input.kind !== undefined) next.kind = input.kind;
    if (input.completedAt !== undefined) next.completedAt = input.completedAt;
    this.tasks.set(id, next);
    return structuredClone(next);
  }

  async delete(id: string): Promise<void> {
    this.tasks.delete(id);
  }
}

export function makeTaskRecord(
  overrides: Partial<TaskRecord> = {},
): TaskRecord {
  const now = new Date('2026-08-19T10:00:00.000Z');
  return {
    id: randomUUID(),
    studentId: '11111111-1111-1111-1111-111111111111',
    createdByUserId: '11111111-1111-1111-1111-111111111111',
    title: 'مرور فصل ۲ ریاضی',
    description: null,
    subject: 'math',
    dueDate: new Date('2026-08-20T00:00:00.000Z'),
    estimatedMinutes: 45,
    priority: 'normal',
    status: 'todo',
    kind: 'study',
    completedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}
