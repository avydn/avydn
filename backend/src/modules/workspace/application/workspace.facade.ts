import { Inject, Injectable, Optional } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { addDayKey, tehranDayKey } from '../domain/dates';
import type { StudySessionMutationResult } from './create-study-session.use-case';
import {
  normalizeWeekStart,
  type StudyPlanRecord,
  type StudyPlanStatus,
} from '../domain/study-plan';
import { GetStudyStatsUseCase } from './get-study-stats.use-case';
import type {
  ListStudySessionsQuery,
  ListStudySessionsResult,
} from './list-study-sessions.use-case';
import type {
  CreateStudySessionInput,
  UpdateStudySessionInput,
} from '../domain/study-session';
import type {
  CreateTaskInput,
  TaskKind,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  UpdateTaskInput,
} from '../domain/task';
import { CreateStudySessionUseCase } from './create-study-session.use-case';
import {
  ApplyStudyPlanUseCase,
  CreateStudyPlanDraftUseCase,
  DeleteStudyPlanUseCase,
  GetStudyPlanUseCase,
  ListStudyPlansUseCase,
  UpdateStudyPlanDraftUseCase,
} from './study-plan.use-cases';
import { CreateTaskUseCase } from './create-task.use-case';
import { DeleteStudySessionUseCase } from './delete-study-session.use-case';
import { DeleteTaskUseCase } from './delete-task.use-case';
import {
  GetTaskCalendarUseCase,
  type TaskCalendarResult,
} from './get-task-calendar.use-case';
import { GetTaskUseCase } from './get-task.use-case';
import { ListStudySessionsUseCase } from './list-study-sessions.use-case';
import { ListTasksUseCase, type ListTasksResult } from './list-tasks.use-case';
import { UpdateStudySessionUseCase } from './update-study-session.use-case';
import { UpdateTaskUseCase } from './update-task.use-case';
import {
  STUDY_SESSION_REPOSITORY,
  type StudySessionRepository,
} from '../infrastructure/persistence/study-session.repository';

/** Cross-module view used by the desktop aggregate; no raw sessions leak. */
export type StudyOverview = {
  minutesToday: number;
  weekMinutes: number;
  targetMinutes: number | null;
  streakDays: number;
};

/**
 * Public facade for other modules.
 * Cross-module callers must use this — never Task repositories.
 */
@Injectable()
export class WorkspaceFacade {
  constructor(
    private readonly createTaskUseCase: CreateTaskUseCase,
    private readonly listTasksUseCase: ListTasksUseCase,
    private readonly getTaskUseCase: GetTaskUseCase,
    private readonly updateTaskUseCase: UpdateTaskUseCase,
    private readonly deleteTaskUseCase: DeleteTaskUseCase,
    private readonly getTaskCalendarUseCase: GetTaskCalendarUseCase,
    private readonly createStudySessionUseCase: CreateStudySessionUseCase,
    private readonly updateStudySessionUseCase: UpdateStudySessionUseCase,
    private readonly deleteStudySessionUseCase: DeleteStudySessionUseCase,
    private readonly listStudySessionsUseCase: ListStudySessionsUseCase,
    private readonly getStudyStatsUseCase: GetStudyStatsUseCase,
    @Inject(STUDY_SESSION_REPOSITORY)
    private readonly studySessions: StudySessionRepository,
    @Optional()
    private readonly createPlanDraftUseCase?: CreateStudyPlanDraftUseCase,
    @Optional() private readonly listPlansUseCase?: ListStudyPlansUseCase,
    @Optional() private readonly getPlanUseCase?: GetStudyPlanUseCase,
    @Optional()
    private readonly updatePlanDraftUseCase?: UpdateStudyPlanDraftUseCase,
    @Optional() private readonly applyPlanUseCase?: ApplyStudyPlanUseCase,
    @Optional() private readonly deletePlanUseCase?: DeleteStudyPlanUseCase,
  ) {}

  createTask(
    authUser: AuthUser,
    input: CreateTaskInput & { studentId?: string },
  ): Promise<TaskRecord> {
    return this.createTaskUseCase.execute(authUser, input);
  }

  listTasks(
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
    return this.listTasksUseCase.execute(authUser, query);
  }

  getTask(authUser: AuthUser, taskId: string): Promise<TaskRecord> {
    return this.getTaskUseCase.execute(authUser, taskId);
  }

  updateTask(
    authUser: AuthUser,
    taskId: string,
    input: UpdateTaskInput,
  ): Promise<TaskRecord> {
    return this.updateTaskUseCase.execute(authUser, taskId, input);
  }

  deleteTask(authUser: AuthUser, taskId: string): Promise<void> {
    return this.deleteTaskUseCase.execute(authUser, taskId);
  }

  getCalendar(
    authUser: AuthUser,
    query: { studentId?: string; from?: string; to?: string },
  ): Promise<TaskCalendarResult> {
    return this.getTaskCalendarUseCase.execute(authUser, query);
  }

  createStudySession(
    authUser: AuthUser,
    input: CreateStudySessionInput,
  ): Promise<StudySessionMutationResult> {
    return this.createStudySessionUseCase.execute(authUser, input);
  }

  updateStudySession(
    authUser: AuthUser,
    id: string,
    input: UpdateStudySessionInput,
  ): Promise<StudySessionMutationResult> {
    return this.updateStudySessionUseCase.execute(authUser, id, input);
  }

  deleteStudySession(authUser: AuthUser, id: string): Promise<void> {
    return this.deleteStudySessionUseCase.execute(authUser, id);
  }

  listStudySessions(
    authUser: AuthUser,
    query: ListStudySessionsQuery,
  ): Promise<ListStudySessionsResult> {
    return this.listStudySessionsUseCase.execute(authUser, query);
  }

  getStudyStats(authUser: AuthUser, range = 'week') {
    return this.getStudyStatsUseCase.execute(authUser, range);
  }

  /** Trusted student id from the caller module, never from a query parameter. */
  createPlanDraft(
    input: Parameters<CreateStudyPlanDraftUseCase['execute']>[0],
  ) {
    if (!this.createPlanDraftUseCase)
      throw new Error('Study plan not available');
    return this.createPlanDraftUseCase.execute(input);
  }

  listPlans(authUser: AuthUser, status?: StudyPlanStatus) {
    if (!this.listPlansUseCase) throw new Error('Study plan not available');
    return this.listPlansUseCase.execute(authUser, status);
  }

  getPlan(authUser: AuthUser, id: string) {
    if (!this.getPlanUseCase) throw new Error('Study plan not available');
    return this.getPlanUseCase.execute(authUser, id);
  }

  updatePlanDraft(
    authUser: AuthUser,
    id: string,
    patch: {
      title?: string;
      rationale?: string | null;
      items?: Array<{
        id?: string;
        day: string;
        subject: string;
        topic?: string | null;
        title: string;
        durationMinutes: number;
        kind?: 'study' | 'homework' | 'exam';
        sortOrder?: number;
      }>;
    },
  ) {
    if (!this.updatePlanDraftUseCase)
      throw new Error('Study plan not available');
    return this.updatePlanDraftUseCase.execute(authUser, id, patch);
  }

  applyPlan(authUser: AuthUser, id: string) {
    if (!this.applyPlanUseCase) throw new Error('Study plan not available');
    return this.applyPlanUseCase.execute(authUser, id);
  }

  deletePlan(authUser: AuthUser, id: string) {
    if (!this.deletePlanUseCase) throw new Error('Study plan not available');
    return this.deletePlanUseCase.execute(authUser, id);
  }

  /** Trusted student id; aggregates sessions over a longer report period. */
  async getStudyRange(
    studentId: string,
    from: string,
    to: string,
  ): Promise<{
    totalMinutes: number;
    activeDays: number;
    dailyAverage: number;
  }> {
    const authUser: AuthUser = {
      id: studentId,
      role: 'student',
      email: null,
      status: 'active',
    };
    let totalMinutes = 0;
    let cursor = from;
    while (cursor <= to) {
      const chunkEnd = addDayKey(cursor, 61) > to ? to : addDayKey(cursor, 61);
      const result = await this.listStudySessionsUseCase.execute(authUser, {
        from: cursor,
        to: chunkEnd,
        page: 1,
        pageSize: 50,
      });
      totalMinutes += result.totalMinutes;
      cursor = addDayKey(chunkEnd, 1);
    }
    // #234: one unpaginated Tehran-day count instead of page-1-only, UTC-keyed.
    const activeDays = await this.studySessions.countActiveDays(
      studentId,
      from,
      to,
    );
    const span = Math.max(
      1,
      Math.round(
        (new Date(`${to}T00:00:00Z`).getTime() -
          new Date(`${from}T00:00:00Z`).getTime()) /
          86_400_000,
      ) + 1,
    );
    return {
      totalMinutes,
      activeDays,
      dailyAverage: Math.round((totalMinutes / span) * 100) / 100,
    };
  }

  /** Today's items from the active plan; used by the desktop widget. */
  async getActivePlanToday(studentId: string): Promise<{
    planId: string;
    title: string;
    rationale: string | null;
    itemsToday: StudyPlanRecord['items'];
  } | null> {
    if (!this.listPlansUseCase) return null;
    const today = tehranDayKey();
    const weekStart = normalizeWeekStart(today);
    const plans = await this.listPlansUseCase.execute(
      { id: studentId, role: 'student', email: null, status: 'active' },
      'active',
    );
    const plan = plans.find((item) => item.weekStart === weekStart);
    if (!plan) return null;
    return {
      planId: plan.id,
      title: plan.title,
      rationale: plan.rationale,
      itemsToday: plan.items.filter((item) => item.day === today),
    };
  }

  /** Trusted student id from an authorized caller, never a query parameter. */
  async getToolTasks(
    studentId: string,
    scope: 'today' | 'overdue' | 'week',
  ): Promise<Array<{ title: string; subject: string; dueDate: string }>> {
    const today = tehranDayKey();
    const query =
      scope === 'today'
        ? { from: today, to: today }
        : scope === 'week'
          ? { from: today, to: addDayKey(today, 6) }
          : { to: addDayKey(today, -1) };
    const result = await this.listTasksUseCase.execute(
      { id: studentId, role: 'student', email: null, status: 'active' },
      query,
    );
    return result.items
      .filter((task) => scope !== 'overdue' || task.status !== 'done')
      .slice(0, 10)
      .map((task) => ({
        title: task.title,
        subject: task.subject,
        dueDate: new Date(task.dueDate).toISOString().slice(0, 10),
      }));
  }

  /** Trusted student id from an authorized caller, never a query parameter. */
  async getToolStudyStats(studentId: string, range: 'week' | 'month') {
    return this.getStudyStatsUseCase.forStudent(studentId, range);
  }

  async getStudyOverview(studentId: string): Promise<StudyOverview> {
    const stats = await this.getStudyStatsUseCase.forStudent(studentId, 'week');
    return {
      minutesToday: stats.todayMinutes,
      weekMinutes: stats.totalMinutes,
      targetMinutes: stats.targetMinutes,
      streakDays: stats.streakDays,
    };
  }
}
