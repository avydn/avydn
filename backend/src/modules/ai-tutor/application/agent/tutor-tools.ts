import { z } from 'zod';
import { AnalyticsFacade } from '../../../analytics/application/analytics.facade';
import { ExamFacade } from '../../../exam/application/exam.facade';
import { KnowledgeFacade } from '../../../knowledge/application/knowledge.facade';
import { WorkspaceFacade } from '../../../workspace/application/workspace.facade';
import type { AgentTool } from './agent-runner';

export const TUTOR_TOOLS = Symbol('TUTOR_TOOLS');

export type TutorToolDeps = {
  knowledge: KnowledgeFacade;
  analytics: AnalyticsFacade;
  workspace: WorkspaceFacade;
  exams: ExamFacade;
};

export function createTutorTools(deps: TutorToolDeps): AgentTool[] {
  return [
    {
      name: 'search_textbook',
      description:
        'جستجو در کتاب\u200cها و محتوای داخلی دانشنامه. وقتی نیاز به منبع معتبر یا صفحه کتاب داری از این ابزار استفاده کن.',
      schema: z.object({
        query: z.string().min(3).max(300),
        subject: z.string().max(100).optional(),
        grade: z.number().int().min(1).max(12).optional(),
      }),
      run: async (args, ctx) => {
        const input = args as {
          query: string;
          subject?: string;
          grade?: number;
        };
        const result = await deps.knowledge.searchForAgent({
          query: input.query,
          subject: input.subject ?? ctx.subjects[0],
          grade: input.grade ?? ctx.grade ?? undefined,
          topK: 5,
        });
        if (result.disabled || result.chunks.length === 0) {
          return {
            content:
              'دانشنامه در حال حاضر در دسترس نیست یا منبع مرتبطی پیدا نشد. از دانش عمومی با برچسب «خارج از کتاب» استفاده کن.',
          };
        }
        return {
          content: result.chunks
            .map(
              (chunk, index) =>
                `${index + 1}. ${chunk.citation.title} (صفحه ${chunk.citation.page ?? 'نامشخص'}): ${chunk.content}`,
            )
            .join('\n\n'),
          citations: result.citations,
          meta: { chunks: result.chunks.length },
        };
      },
    },
    {
      name: 'get_my_weak_topics',
      description: 'نقاط ضعف دانش\u200cآموز بر اساس گفتگوها و آزمون\u200cها.',
      schema: z.object({}),
      run: async (_args, ctx) => {
        const topics = await deps.analytics.getWeakTopics(ctx.userId);
        return {
          content:
            topics.length === 0
              ? 'هنوز داده کافی برای تشخیص نقاط ضعف وجود ندارد.'
              : topics
                  .map(
                    (topic) =>
                      `${topic.subject} — ${topic.topic}: تسلط ${topic.mastery}%`,
                  )
                  .join('\n'),
        };
      },
    },
    {
      name: 'get_my_tasks',
      description: 'تسک\u200cها و تکالیف دانش\u200cآموز.',
      schema: z.object({
        scope: z.enum(['today', 'overdue', 'week']).optional(),
      }),
      run: async (args, ctx) => {
        const scope = (args as { scope?: 'today' | 'overdue' | 'week' }).scope;
        const tasks = await deps.workspace.getToolTasks(
          ctx.userId,
          scope ?? 'today',
        );
        return {
          content:
            tasks.length === 0
              ? 'تسکی در بازه درخواست\u200cشده وجود ندارد.'
              : tasks
                  .map(
                    (task) =>
                      `${task.title} (${task.subject}) — ${task.dueDate}`,
                  )
                  .join('\n'),
        };
      },
    },
    {
      name: 'get_my_study_stats',
      description: 'زمان مطالعه و تداوم دانش\u200cآموز.',
      schema: z.object({ range: z.enum(['week', 'month']).optional() }),
      run: async (args, ctx) => {
        const range = (args as { range?: 'week' | 'month' }).range ?? 'week';
        const stats = await deps.workspace.getToolStudyStats(ctx.userId, range);
        return {
          content: `مجموع مطالعه: ${stats.totalMinutes} دقیقه، امروز: ${stats.todayMinutes} دقیقه، تداوم: ${stats.streakDays} روز.`,
        };
      },
    },
    {
      name: 'get_my_exam_history',
      description: 'خلاصه آزمون\u200cهای اخیر دانش\u200cآموز.',
      schema: z.object({ limit: z.number().int().min(1).max(10).optional() }),
      run: async (args, ctx) => {
        const limit = (args as { limit?: number }).limit ?? 5;
        const [signals, attempts] = await Promise.all([
          deps.exams.getStudentExamSignals(ctx.userId),
          deps.exams.getRecentAttempts(ctx.userId),
        ]);
        const recent = attempts.slice(0, limit);
        return {
          content:
            recent.length === 0
              ? 'هنوز آزمونی ثبت نشده است.'
              : [
                  `تعداد آزمون\u200cها: ${signals.attempts}`,
                  ...recent.map((attempt) => {
                    const score = Number(attempt.score ?? 0);
                    const percent =
                      attempt.maxScore > 0
                        ? Math.round((score / attempt.maxScore) * 100)
                        : 0;
                    return `آزمون ${attempt.examId}: ${percent}%`;
                  }),
                ].join('\n'),
        };
      },
    },
  ];
}
