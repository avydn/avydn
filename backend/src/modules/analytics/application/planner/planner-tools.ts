/* eslint-disable @typescript-eslint/require-await */
import { z } from 'zod';
import type { AgentTool } from '../../../ai-tutor/application/agent/agent-runner';
import { WorkspaceFacade } from '../../../workspace/application/workspace.facade';
import { topicsForSubject } from '../../domain/topic-catalog';
import { parseAgentPlan } from '../../../workspace/domain/plan-validation';
import {
  normalizeDailyMinutes,
  normalizeDaysOff,
  normalizeWeekStart,
  type PlanConstraints,
} from '../../../workspace/domain/study-plan';

export const PLANNER_TOOLS = Symbol('PLANNER_TOOLS');

export type PlannerToolDeps = {
  workspace: WorkspaceFacade;
};

export function createPlannerTools(deps: PlannerToolDeps): AgentTool[] {
  return [
    {
      name: 'get_curriculum_topics',
      description: 'فهرست مباحث کتاب درسی برای یک درس و پایه تحصیلی.',
      schema: z.object({
        subject: z.string().min(1).max(64),
        grade: z.number().int().min(1).max(12).optional(),
      }),
      run: async (args) => {
        const subject = (args as { subject: string }).subject;
        const topics = topicsForSubject(subject);
        return { content: topics.join('\n') };
      },
    },
    {
      name: 'get_available_capacity',
      description: 'تسکها و زمان مطالعه ثبتشده در هفته هدف.',
      schema: z.object({ weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
      run: async (args, ctx) => {
        const weekStart = (args as { weekStart: string }).weekStart;
        const [tasks, stats] = await Promise.all([
          deps.workspace.getToolTasks(ctx.userId, 'week'),
          deps.workspace.getToolStudyStats(ctx.userId, 'week'),
        ]);
        return {
          content: [
            `هفته آغازین: ${normalizeWeekStart(weekStart)}`,
            `تسکهای هفته: ${tasks.length}`,
            ...tasks.map((task) => `${task.title} (${task.dueDate})`),
            `زمان مطالعه ثبتشده: ${stats.totalMinutes} دقیقه`,
          ].join('\n'),
        };
      },
    },
    {
      name: 'create_study_plan_draft',
      description:
        'ثبت پیشنویس برنامه هفتگی. تنها ابزار پایانی؛ خروجی باید JSON معتبر بر اساس محدودیتها باشد.',
      schema: z.object({
        weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        title: z.string().min(2).max(120),
        rationale: z.string().max(2000).nullable().optional(),
        items: z
          .array(
            z.object({
              day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
              subject: z.string().min(1).max(64),
              topic: z.string().max(120).nullable().optional(),
              title: z.string().min(2).max(120),
              durationMinutes: z.coerce.number().int().min(5).max(480),
              kind: z.enum(['study', 'homework', 'exam']).optional(),
              sortOrder: z.coerce.number().int().min(0).max(100).optional(),
            }),
          )
          .min(1)
          .max(21),
      }),
      run: async (args, ctx) => {
        const meta = (ctx as typeof ctx & { constraints?: PlanConstraints })
          .constraints;
        const constraints: PlanConstraints = meta ?? {
          dailyMinutes: normalizeDailyMinutes(undefined),
          daysOff: normalizeDaysOff([]),
        };
        const draft = parseAgentPlan(
          JSON.stringify(args),
          normalizeWeekStart((args as { weekStart: string }).weekStart),
          constraints,
        );
        return {
          content: JSON.stringify(draft),
          meta: { terminal: true },
        };
      },
    },
  ];
}
