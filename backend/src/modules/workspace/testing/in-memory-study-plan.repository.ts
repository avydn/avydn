/* eslint-disable @typescript-eslint/require-await */
import { randomUUID } from 'node:crypto';
import type {
  StudyPlanItemRecord,
  StudyPlanRecord,
  StudyPlanStatus,
} from '../domain/study-plan';
import { WorkspaceDomainError } from '../domain/workspace.errors';
import type { CreateTaskRecordInput } from '../infrastructure/persistence/task.repository';
import type {
  NewStudyPlan,
  StudyPlanDraftPatch,
  StudyPlanRepository,
} from '../infrastructure/persistence/study-plan.repository';

export class InMemoryStudyPlanRepository implements StudyPlanRepository {
  private readonly plans = new Map<string, StudyPlanRecord>();

  constructor(
    private readonly createTask?: (
      input: CreateTaskRecordInput,
    ) => Promise<{ id: string }>,
  ) {}

  async createDraft(input: NewStudyPlan): Promise<StudyPlanRecord> {
    const now = new Date();
    const plan: StudyPlanRecord = {
      id: input.id,
      studentId: input.studentId,
      title: input.title,
      weekStart: input.weekStart,
      status: 'draft',
      origin: input.origin,
      rationale: input.rationale,
      modelMeta: input.modelMeta,
      createdAt: now,
      updatedAt: now,
      items: input.items.map((item, index) => ({
        id: item.id ?? randomUUID(),
        planId: input.id,
        day: item.day,
        subject: item.subject,
        topic: item.topic ?? null,
        title: item.title,
        durationMinutes: item.durationMinutes,
        kind: item.kind ?? 'study',
        taskId: null,
        sortOrder: item.sortOrder ?? index,
      })),
    };
    this.plans.set(plan.id, structuredClone(plan));
    return structuredClone(plan);
  }

  async findByIdForStudent(id: string, studentId: string) {
    const plan = this.plans.get(id);
    return plan && plan.studentId === studentId ? structuredClone(plan) : null;
  }

  async list(studentId: string, status?: StudyPlanStatus) {
    return [...this.plans.values()]
      .filter(
        (plan) =>
          plan.studentId === studentId && (!status || plan.status === status),
      )
      .sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1))
      .map((plan) => structuredClone(plan));
  }

  async findActiveForWeek(studentId: string, weekStart: string) {
    const found = [...this.plans.values()].find(
      (plan) =>
        plan.studentId === studentId &&
        plan.weekStart === weekStart &&
        plan.status === 'active',
    );
    return found ? structuredClone(found) : null;
  }

  async updateDraft(id: string, patch: StudyPlanDraftPatch) {
    const plan = this.plans.get(id);
    // Mirror the Prisma repository (#238): the status check is the
    // invariant, not just a use-case pre-check.
    if (!plan || plan.status !== 'draft') {
      throw new WorkspaceDomainError(
        'CONFLICT',
        'فقط پیش‌نویس قابل ویرایش است.',
      );
    }
    plan.title = patch.title ?? plan.title;
    if (patch.rationale !== undefined) plan.rationale = patch.rationale;
    plan.items = patch.items.map((item, index): StudyPlanItemRecord => ({
      id: item.id ?? randomUUID(),
      planId: id,
      day: item.day,
      subject: item.subject,
      topic: item.topic ?? null,
      title: item.title,
      durationMinutes: item.durationMinutes,
      kind: item.kind ?? 'study',
      taskId: null,
      sortOrder: item.sortOrder ?? index,
    }));
    plan.updatedAt = new Date();
    return structuredClone(plan);
  }

  async apply(id: string, studentId: string, tasks: CreateTaskRecordInput[]) {
    const plan = this.plans.get(id);
    if (!plan || plan.studentId !== studentId)
      throw new Error('plan not found');
    // Claim atomically (#134): no await between the status check and the
    // write, so a concurrent apply observes `active` and becomes a no-op.
    if (plan.status !== 'draft') {
      // Mirror the Prisma repository: an archived plan is a conflict, never a
      // silent success (the use-case guard may be stale under concurrency).
      if (plan.status === 'archived') {
        throw new WorkspaceDomainError('CONFLICT', 'برنامه بایگانی شده است.');
      }
      return structuredClone(plan);
    }
    const snapshot = structuredClone(plan);
    plan.status = 'active';
    plan.updatedAt = new Date();
    try {
      for (let index = 0; index < plan.items.length; index += 1) {
        const task = tasks[index];
        if (!task) throw new Error('missing task');
        const created = this.createTask
          ? await this.createTask(task)
          : { id: task.id };
        plan.items[index].taskId = created.id;
      }
      for (const other of this.plans.values()) {
        if (
          other.id !== id &&
          other.studentId === studentId &&
          other.weekStart === plan.weekStart &&
          other.status === 'active'
        ) {
          other.status = 'archived';
        }
      }
      return structuredClone(plan);
    } catch (error) {
      this.plans.set(id, snapshot);
      throw error;
    }
  }

  async archiveActive(studentId: string, weekStart: string) {
    for (const plan of this.plans.values()) {
      if (
        plan.studentId === studentId &&
        plan.weekStart === weekStart &&
        plan.status === 'active'
      ) {
        plan.status = 'archived';
      }
    }
  }

  async delete(id: string) {
    const plan = this.plans.get(id);
    if (!plan || plan.status === 'active') return false;
    return this.plans.delete(id);
  }
}
