import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import {
  normalizeDailyMinutes,
  normalizeDaysOff,
  normalizeWeekStart,
  validatePlanItems,
  type PlanConstraints,
  type StudyPlanRecord,
} from '../domain/study-plan';
import { WorkspaceDomainError } from '../domain/workspace.errors';
import {
  STUDY_PLAN_REPOSITORY,
  type StudyPlanDraftPatch,
  type StudyPlanRepository,
} from '../infrastructure/persistence/study-plan.repository';
import type { CreateTaskRecordInput } from '../infrastructure/persistence/task.repository';
import { assertStudyStudent } from './study-access';

function constraintsOf(plan: StudyPlanRecord): PlanConstraints {
  const meta = plan.modelMeta ?? {};
  return {
    dailyMinutes: normalizeDailyMinutes(
      typeof meta.dailyMinutes === 'number' ? meta.dailyMinutes : undefined,
    ),
    daysOff: normalizeDaysOff(
      Array.isArray(meta.daysOff) ? (meta.daysOff as number[]) : [],
    ),
  };
}

async function ownedPlan(
  repository: StudyPlanRepository,
  id: string,
  studentId: string,
): Promise<StudyPlanRecord> {
  const plan = await repository.findByIdForStudent(id, studentId);
  if (!plan) throw new WorkspaceDomainError('NOT_FOUND', 'برنامه پیدا نشد.');
  return plan;
}

@Injectable()
export class CreateStudyPlanDraftUseCase {
  constructor(
    @Inject(STUDY_PLAN_REPOSITORY)
    private readonly plans: StudyPlanRepository,
  ) {}

  async execute(input: {
    studentId: string;
    title: string;
    weekStart: string;
    rationale: string | null;
    origin: 'agent' | 'manual';
    modelMeta: Record<string, unknown> | null;
    items: Parameters<typeof validatePlanItems>[0];
    dailyMinutes: number;
    daysOff: number[];
  }): Promise<StudyPlanRecord> {
    const weekStart = normalizeWeekStart(input.weekStart);
    const constraints = {
      dailyMinutes: normalizeDailyMinutes(input.dailyMinutes),
      daysOff: normalizeDaysOff(input.daysOff),
    };
    const items = validatePlanItems(input.items, weekStart, constraints);
    return this.plans.createDraft({
      id: randomUUID(),
      studentId: input.studentId,
      title: input.title,
      weekStart,
      origin: input.origin,
      rationale: input.rationale,
      modelMeta: {
        ...(input.modelMeta ?? {}),
        dailyMinutes: constraints.dailyMinutes,
        daysOff: constraints.daysOff,
      },
      items,
    });
  }
}

@Injectable()
export class ListStudyPlansUseCase {
  constructor(
    @Inject(STUDY_PLAN_REPOSITORY)
    private readonly plans: StudyPlanRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    status?: StudyPlanRecord['status'],
  ): Promise<StudyPlanRecord[]> {
    assertStudyStudent(authUser);
    return this.plans.list(authUser.id, status);
  }
}

@Injectable()
export class GetStudyPlanUseCase {
  constructor(
    @Inject(STUDY_PLAN_REPOSITORY)
    private readonly plans: StudyPlanRepository,
  ) {}

  async execute(authUser: AuthUser, id: string): Promise<StudyPlanRecord> {
    assertStudyStudent(authUser);
    return ownedPlan(this.plans, id, authUser.id);
  }
}

@Injectable()
export class UpdateStudyPlanDraftUseCase {
  constructor(
    @Inject(STUDY_PLAN_REPOSITORY)
    private readonly plans: StudyPlanRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    id: string,
    patch: {
      title?: string;
      rationale?: string | null;
      items?: StudyPlanDraftPatch['items'];
    },
  ): Promise<StudyPlanRecord> {
    assertStudyStudent(authUser);
    const plan = await ownedPlan(this.plans, id, authUser.id);
    if (plan.status !== 'draft') {
      throw new WorkspaceDomainError(
        'CONFLICT',
        'فقط پیش‌نویس قابل ویرایش است.',
      );
    }
    const constraints = constraintsOf(plan);
    const items = patch.items
      ? validatePlanItems(patch.items, plan.weekStart, constraints)
      : plan.items;
    return this.plans.updateDraft(id, {
      title: patch.title?.trim() || plan.title,
      rationale: patch.rationale ?? plan.rationale,
      items,
    });
  }
}

@Injectable()
export class ApplyStudyPlanUseCase {
  constructor(
    @Inject(STUDY_PLAN_REPOSITORY)
    private readonly plans: StudyPlanRepository,
  ) {}

  async execute(authUser: AuthUser, id: string): Promise<StudyPlanRecord> {
    assertStudyStudent(authUser);
    const plan = await ownedPlan(this.plans, id, authUser.id);
    if (plan.status === 'archived') {
      throw new WorkspaceDomainError('CONFLICT', 'برنامه بایگانی شده است.');
    }
    if (plan.status === 'active') return plan;
    const tasks: CreateTaskRecordInput[] = plan.items.map((item) => ({
      id: randomUUID(),
      studentId: authUser.id,
      createdByUserId: authUser.id,
      title: item.title,
      description: null,
      subject: item.subject,
      dueDate: new Date(`${item.day}T00:00:00.000Z`),
      estimatedMinutes: item.durationMinutes,
      priority: 'normal',
      kind: item.kind,
    }));
    return this.plans.apply(id, authUser.id, tasks);
  }
}

@Injectable()
export class DeleteStudyPlanUseCase {
  constructor(
    @Inject(STUDY_PLAN_REPOSITORY)
    private readonly plans: StudyPlanRepository,
  ) {}

  async execute(authUser: AuthUser, id: string): Promise<void> {
    assertStudyStudent(authUser);
    const plan = await ownedPlan(this.plans, id, authUser.id);
    if (plan.status === 'active') {
      throw new WorkspaceDomainError(
        'CONFLICT',
        'برنامه فعال را نمی‌توان حذف کرد.',
      );
    }
    const deleted = await this.plans.delete(id);
    if (!deleted) {
      throw new WorkspaceDomainError(
        'CONFLICT',
        'برنامه فعال را نمی‌توان حذف کرد.',
      );
    }
  }
}
