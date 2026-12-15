import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { dayKeyToDate } from '../../domain/dates';
import type {
  TaskKind,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from '../../domain/task';
import type {
  CreateTaskRecordInput,
  ListTasksQuery,
  TaskRepository,
  UpdateTaskRecordInput,
} from './task.repository';

type TaskRow = {
  id: string;
  studentId: string;
  createdByUserId: string | null;
  title: string;
  description: string | null;
  subject: string;
  dueDate: Date;
  estimatedMinutes: number;
  priority: TaskPriority;
  status: TaskStatus;
  kind: TaskKind;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class PrismaTaskRepository implements TaskRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateTaskRecordInput): Promise<TaskRecord> {
    const row = await this.prisma.task.create({
      data: {
        id: input.id,
        studentId: input.studentId,
        createdByUserId: input.createdByUserId,
        title: input.title,
        description: input.description,
        subject: input.subject,
        dueDate: input.dueDate,
        estimatedMinutes: input.estimatedMinutes,
        priority: input.priority,
        kind: input.kind,
        status: 'todo',
      },
    });
    return this.map(row);
  }

  async findById(id: string): Promise<TaskRecord | null> {
    const row = await this.prisma.task.findUnique({ where: { id } });
    return row ? this.map(row) : null;
  }

  async list(query: ListTasksQuery): Promise<TaskRecord[]> {
    const rows = await this.prisma.task.findMany({
      where: {
        studentId: query.studentId,
        status: query.status,
        priority: query.priority,
        kind: query.kind,
        dueDate: dueDateFilter(query.from, query.to),
      },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((row) => this.map(row));
  }

  async update(id: string, input: UpdateTaskRecordInput): Promise<TaskRecord> {
    const row = await this.prisma.task.update({
      where: { id },
      data: {
        title: input.title,
        description: input.description,
        subject: input.subject,
        dueDate: input.dueDate,
        estimatedMinutes: input.estimatedMinutes,
        priority: input.priority,
        status: input.status,
        kind: input.kind,
        completedAt: input.completedAt,
      },
    });
    return this.map(row);
  }

  async delete(id: string): Promise<void> {
    await this.prisma.task.delete({ where: { id } });
  }

  private map(row: TaskRow): TaskRecord {
    return {
      id: row.id,
      studentId: row.studentId,
      createdByUserId: row.createdByUserId,
      title: row.title,
      description: row.description,
      subject: row.subject,
      dueDate: row.dueDate,
      estimatedMinutes: row.estimatedMinutes,
      priority: row.priority,
      status: row.status,
      kind: row.kind,
      completedAt: row.completedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}

function dueDateFilter(from?: string, to?: string) {
  if (!from && !to) return undefined;
  return {
    gte: from ? dayKeyToDate(from) : undefined,
    lte: to ? dayKeyToDate(to) : undefined,
  };
}
