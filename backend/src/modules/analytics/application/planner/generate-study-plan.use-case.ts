import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../../common/auth';
import { AgentRunner } from '../../../ai-tutor/application/agent/agent-runner';
import { buildPlannerSystemPrompt } from '../../../ai-tutor/domain/prompt-policy';
import { ExamFacade } from '../../../exam/application/exam.facade';
import { ProfileFacade } from '../../../profile/application/profile.facade';
import { WorkspaceFacade } from '../../../workspace/application/workspace.facade';
import { parseAgentPlan } from '../../../workspace/domain/plan-validation';
import {
  addDayKey,
  tehranDayKey,
  weekdayIndexUtcDate,
} from '../../../workspace/domain/dates';
import {
  normalizeDailyMinutes,
  normalizeDaysOff,
  normalizeWeekStart,
  PLAN_ITEMS_PER_DAY_MAX,
  type StudyPlanItemInput,
  type StudyPlanRecord,
} from '../../../workspace/domain/study-plan';
import { AnalyticsDomainError } from '../../domain/analytics.errors';
import { topicsForSubject } from '../../domain/topic-catalog';
import { PLANNER_TOOLS } from './planner-tools';
import type { AgentTool } from '../../../ai-tutor/application/agent/agent-runner';

export type GeneratePlanInput = {
  weekStart?: string;
  dailyMinutes?: number;
  daysOff?: number[];
  focusSubjects?: string[];
  preferences?: { examSoon?: boolean; includeReview?: boolean };
};

export type GeneratedPlan = {
  plan: StudyPlanRecord;
  fallback: boolean;
  weakTopics: string[];
};

@Injectable()
export class GenerateStudyPlanUseCase {
  constructor(
    private readonly workspace: WorkspaceFacade,
    private readonly exams: ExamFacade,
    private readonly profiles: ProfileFacade,
    private readonly agent: AgentRunner,
    @Inject(PLANNER_TOOLS) private readonly tools: AgentTool[],
  ) {}

  async execute(
    authUser: AuthUser,
    input: GeneratePlanInput = {},
  ): Promise<GeneratedPlan> {
    if (authUser.role !== 'student') {
      throw new AnalyticsDomainError(
        'FORBIDDEN',
        'برنامه مطالعه فقط برای دانشآموزان است.',
      );
    }
    const weekStart = normalizeWeekStart(input.weekStart ?? tehranDayKey());
    const dailyMinutes = normalizeDailyMinutes(input.dailyMinutes);
    const daysOff = normalizeDaysOff(input.daysOff);
    const profile = await this.profiles.getProfile(authUser);
    const grade = profile.student?.grade ?? null;
    const track = profile.student?.track ?? null;
    const subjects = input.focusSubjects?.length
      ? input.focusSubjects
      : (profile.student?.subjects ?? []);

    const [signals, nextExam] = await Promise.all([
      this.exams.getStudentExamSignals(authUser.id).catch(() => null),
      this.exams.getNextExamForStudent(authUser.id).catch(() => null),
    ]);
    const weakTopics = (signals?.topicAccuracy ?? [])
      .slice()
      .sort((a, b) => a.correctRate - b.correctRate)
      .slice(0, 5)
      .map((topic) => topic.topic);
    const systemPrompt = [
      buildPlannerSystemPrompt({
        subject: subjects[0] ?? 'math',
        grade,
        track,
      }),
      `هفته آغازین: ${weekStart}. ظرفیت هر روز: ${dailyMinutes} دقیقه.`,
      ` روزهای تعطیل (۰=شنبه): ${daysOff.join(', ') || 'هیچ'}.`,
      weakTopics.length
        ? `مباحث ضعیف: ${weakTopics.join('، ')}.`
        : 'هنوز آزمونی برای تشخیص نقاط ضعف ثبت نشده است.',
      nextExam ? `آزمون پیش رو: ${nextExam.title}.` : '',
      input.preferences?.examSoon
        ? 'کاربر گفته آزمون نزدیک است؛ مرور را در اولویت بگذار.'
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    let draft: {
      title: string;
      rationale: string | null;
      items: StudyPlanItemInput[];
    };
    let fallback = false;
    let modelMeta: Record<string, unknown> | null = null;
    let rawText = '';
    try {
      const result = await this.agent.run({
        mode: 'planner',
        context: {
          userId: authUser.id,
          mode: 'planner',
          grade,
          track,
          subjects,
          ...{ constraints: { dailyMinutes, daysOff } },
        },
        systemPrompt,
        messages: [
          {
            role: 'user',
            content: `برنامه هفتگی پیشنهادی بساز. weekStart=${weekStart}, dailyMinutes=${dailyMinutes}, daysOff=${JSON.stringify(daysOff)}`,
          },
        ],
        tools: this.tools,
        responseFormat: { type: 'json_object' },
      });
      rawText = result.text;
      draft = parseAgentPlan(rawText, weekStart, { dailyMinutes, daysOff });
      modelMeta = {
        model: result.model,
        steps: result.steps,
        tools: result.tools,
        latencyMs: result.latencyMs,
      };
    } catch {
      fallback = true;
      draft = ruleBasedDraft({
        weekStart,
        dailyMinutes,
        daysOff,
        subjects,
        weakTopics,
        includeReview: input.preferences?.includeReview !== false,
      });
      modelMeta = { model: 'rule-based' };
    }

    const plan = await this.workspace.createPlanDraft({
      studentId: authUser.id,
      title: draft.title,
      weekStart,
      rationale: draft.rationale,
      origin: 'agent',
      modelMeta,
      items: draft.items,
      dailyMinutes,
      daysOff,
    });
    return { plan, fallback, weakTopics };
  }
}

function ruleBasedDraft(input: {
  weekStart: string;
  dailyMinutes: number;
  daysOff: number[];
  subjects: string[];
  weakTopics: string[];
  includeReview: boolean;
}): { title: string; rationale: string | null; items: StudyPlanItemInput[] } {
  const subjects = input.subjects.length ? input.subjects : ['math'];
  const topics = input.weakTopics.length
    ? input.weakTopics
    : subjects.flatMap((subject) => topicsForSubject(subject));
  const perItem = Math.max(
    5,
    Math.min(60, Math.floor(input.dailyMinutes / PLAN_ITEMS_PER_DAY_MAX)),
  );
  const items: StudyPlanItemInput[] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const day = addDayKey(input.weekStart, offset);
    if (input.daysOff.includes(weekdayIndexUtcDate(day))) continue;
    for (let slot = 0; slot < PLAN_ITEMS_PER_DAY_MAX; slot += 1) {
      const topic =
        topics[(offset * PLAN_ITEMS_PER_DAY_MAX + slot) % topics.length] ??
        'مرور فصل کتاب';
      items.push({
        day,
        subject: subjects[(offset + slot) % subjects.length] ?? 'math',
        topic,
        title:
          input.includeReview && slot === 0
            ? `مرور ${topic}`
            : `تمرین ${topic}`,
        durationMinutes: perItem,
        kind: 'study',
        sortOrder: slot,
      });
    }
  }
  return {
    title: 'برنامه پیشنهادی هفته',
    rationale:
      'این برنامه بر اساس مباحث ضعیف آزمونها، زمان مطالعه ثبتشده و ظرفیت شما ساخته شده است.',
    items,
  };
}
