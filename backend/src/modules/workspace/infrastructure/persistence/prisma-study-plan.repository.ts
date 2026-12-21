import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { dayKeyToDate, dateToDayKey } from '../../domain/dates';
import type {
  StudyPlanItemRecord,
  StudyPlanRecord,
  StudyPlanStatus,
} from '../../domain/study-plan';
import { WorkspaceDomainError } from '../../domain/workspace.errors';
import type { CreateTaskRecordInput } from './task.repository';
import type {
  NewStudyPlan,
  StudyPlanDraftPatch,
  StudyPlanRepository,
} from './study-plan.repository';

@Injectable()
export class PrismaStudyPlanRepository implements StudyPlanRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createDraft(input: NewStudyPlan): Promise<StudyPlanRecord> {
    const row = await this.prisma.studyPlan.create({
      data: {
        id: input.id,
        studentId: input.studentId,
        title: input.title,
        weekStart: dayKeyToDate(input.weekStart),
        origin: input.origin,
        rationale: input.rationale,
        modelMeta: input.modelMeta as never,
        items: {
          create: input.items.map((item, index) => ({
            id: item.id ?? randomUUID(),
            day: dayKeyToDate(item.day),
            subject: item.subject,
            topic: item.topic ?? null,
            title: item.title,
            durationMinutes: item.durationMinutes,
            kind: item.kind ?? 'study',
            sortOrder: item.sortOrder ?? index,
          })),
        },
      },
      include: { items: { orderBy: [{ day: 'asc' }, { sortOrder: 'asc' }] } },
    });
    return mapPlan(row);
  }

  async findByIdForStudent(
    id: string,
    studentId: string,
  ): Promise<StudyPlanRecord | null> {
    const row = await this.prisma.studyPlan.findFirst({
      where: { id, studentId },
      include: { items: { orderBy: [{ day: 'asc' }, { sortOrder: 'asc' }] } },
    });
    return row ? mapPlan(row) : null;
  }

  async list(
    studentId: string,
    status?: StudyPlanStatus,
  ): Promise<StudyPlanRecord[]> {
    const rows = await this.prisma.studyPlan.findMany({
      where: { studentId, ...(status ? { status } : {}) },
      orderBy: { weekStart: 'desc' },
      include: { items: { orderBy: [{ day: 'asc' }, { sortOrder: 'asc' }] } },
    });
    return rows.map(mapPlan);
  }

  async findActiveForWeek(
    studentId: string,
    weekStart: string,
  ): Promise<StudyPlanRecord | null> {
    const row = await this.prisma.studyPlan.findFirst({
      where: {
        studentId,
        weekStart: dayKeyToDate(weekStart),
        status: 'active',
      },
      include: { items: { orderBy: [{ day: 'asc' }, { sortOrder: 'asc' }] } },
    });
    return row ? mapPlan(row) : null;
  }

  async updateDraft(
    id: string,
    patch: StudyPlanDraftPatch,
  ): Promise<StudyPlanRecord> {
    return this.prisma.$transaction(async (tx) => {
      // Claim the draft with a conditional update (#238): a save racing
      // apply blocks on the row lock, re-evaluates `status = 'draft'` after
      // apply commits, and becomes a no-op instead of deleting the items
      // apply just linked tasks to.
      const claimed = await tx.studyPlan.updateMany({
        where: { id, status: 'draft' },
        // A title-less patch still needs a non-empty SET for the claim;
        // writing the status back is a no-op.
        data:
          patch.title === undefined
            ? { status: 'draft' }
            : { title: patch.title },
      });
      if (claimed.count === 0) {
        throw new WorkspaceDomainError(
          'CONFLICT',
          'فقط پیش‌نویس قابل ویرایش است.',
        );
      }
      await tx.studyPlanItem.deleteMany({ where: { planId: id } });
      await tx.studyPlan.update({
        where: { id },
        data: {
          ...(patch.rationale !== undefined
            ? { rationale: patch.rationale }
            : {}),
          items: {
            create: patch.items.map((item, index) => ({
              id: item.id ?? randomUUID(),
              day: dayKeyToDate(item.day),
              subject: item.subject,
              topic: item.topic ?? null,
              title: item.title,
              durationMinutes: item.durationMinutes,
              kind: item.kind ?? 'study',
              sortOrder: item.sortOrder ?? index,
            })),
          },
        },
      });
      const row = await tx.studyPlan.findUniqueOrThrow({
        where: { id },
        include: { items: { orderBy: [{ day: 'asc' }, { sortOrder: 'asc' }] } },
      });
      return mapPlan(row);
    });
  }

  async apply(
    id: string,
    studentId: string,
    tasks: CreateTaskRecordInput[],
  ): Promise<StudyPlanRecord> {
    return this.prisma.$transaction(async (tx) => {
      const plan = await tx.studyPlan.findFirst({ where: { id, studentId } });
      if (!plan) throw new Error('plan not found');
      // Claim the draft with a conditional update (#134): of two concurrent
      // applies only one can flip draft -> active. The loser blocks on the
      // row lock until the winner commits, re-evaluates the condition to
      // zero rows, and becomes a no-op instead of creating tasks twice.
      const claimed = await tx.studyPlan.updateMany({
        where: { id, studentId, status: 'draft' },
        data: { status: 'active' },
      });
      if (claimed.count === 0) {
        const current = await tx.studyPlan.findFirst({
          where: { id, studentId },
          include: {
            items: { orderBy: [{ day: 'asc' }, { sortOrder: 'asc' }] },
          },
        });
        if (!current) throw new Error('plan not found');
        // The pre-transaction guard can be stale: another apply may have
        // archived the plan between that read and this claim (#134).
        if (current.status === 'archived') {
          throw new WorkspaceDomainError('CONFLICT', 'برنامه بایگانی شده است.');
        }
        return mapPlan(current);
      }
      // Best-effort single active plan per week: two applies of *different*
      // plans for the same week can still both commit as active, because each
      // only sees the other's uncommitted claim as draft. The claim above
      // serializes concurrent applies of the same plan only (#134).
      await tx.studyPlan.updateMany({
        where: {
          studentId,
          weekStart: plan.weekStart,
          status: 'active',
          id: { not: id },
        },
        data: { status: 'archived' },
      });
      const items = await tx.studyPlanItem.findMany({
        where: { planId: id },
        orderBy: [{ day: 'asc' }, { sortOrder: 'asc' }],
      });
      for (let index = 0; index < items.length; index += 1) {
        const task = tasks[index];
        if (!task) throw new Error('missing task');
        await tx.task.create({
          data: {
            ...task,
            description: task.description ?? null,
            dueDate: task.dueDate,
          },
        });
        await tx.studyPlanItem.update({
          where: { id: items[index].id },
          data: { taskId: task.id },
        });
      }
      const row = await tx.studyPlan.findUniqueOrThrow({
        where: { id },
        include: { items: { orderBy: [{ day: 'asc' }, { sortOrder: 'asc' }] } },
      });
      return mapPlan(row);
    });
  }

  async archiveActive(studentId: string, weekStart: string): Promise<void> {
    await this.prisma.studyPlan.updateMany({
      where: {
        studentId,
        weekStart: dayKeyToDate(weekStart),
        status: 'active',
      },
      data: { status: 'archived' },
    });
  }

  async delete(id: string): Promise<boolean> {
    // The status condition is the invariant (#238): the use-case check is a
    // pre-transaction read and a concurrent apply may have made the plan
    // active since. Archived plans stay deletable, as before.
    const result = await this.prisma.studyPlan.deleteMany({
      where: { id, status: { not: 'active' } },
    });
    return result.count > 0;
  }
}

type PlanRow = {
  id: string;
  studentId: string;
  title: string;
  weekStart: Date;
  status: StudyPlanStatus;
  origin: 'agent' | 'manual';
  rationale: string | null;
  modelMeta: unknown;
  createdAt: Date;
  updatedAt: Date;
  items: Array<{
    id: string;
    planId: string;
    day: Date;
    subject: string;
    topic: string | null;
    title: string;
    durationMinutes: number;
    kind: 'study' | 'homework' | 'exam';
    taskId: string | null;
    sortOrder: number;
  }>;
};

function mapPlan(row: PlanRow): StudyPlanRecord {
  return {
    id: row.id,
    studentId: row.studentId,
    title: row.title,
    weekStart: dateToDayKey(row.weekStart),
    status: row.status,
    origin: row.origin,
    rationale: row.rationale,
    modelMeta: (row.modelMeta ?? null) as Record<string, unknown> | null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    items: row.items.map((item): StudyPlanItemRecord => ({
      id: item.id,
      planId: item.planId,
      day: dateToDayKey(item.day),
      subject: item.subject,
      topic: item.topic,
      title: item.title,
      durationMinutes: item.durationMinutes,
      kind: item.kind,
      taskId: item.taskId,
      sortOrder: item.sortOrder,
    })),
  };
}
