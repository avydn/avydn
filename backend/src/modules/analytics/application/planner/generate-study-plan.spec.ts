/* eslint-disable @typescript-eslint/require-await */
import type { AuthUser } from '../../../../common/auth';
import { ApplyStudyPlanUseCase } from '../../../workspace/application/study-plan.use-cases';
import { InMemoryStudyPlanRepository } from '../../../workspace/testing/in-memory-study-plan.repository';
import { validatePlanItems } from '../../../workspace/domain/study-plan';
import { GenerateStudyPlanUseCase } from './generate-study-plan.use-case';

const user: AuthUser = {
  id: 'student-1',
  role: 'student',
  email: null,
  status: 'active',
};
const WEEK = '2026-12-12';

function agentStub(text: string | null) {
  return {
    run: jest.fn(async () => {
      if (text === null) throw new Error('LLM unavailable');
      return {
        text,
        citations: [],
        steps: 2,
        tools: ['create_study_plan_draft'],
        model: 'fake-model',
        latencyMs: 12,
      };
    }),
  };
}

function workspaceStub() {
  return {
    createPlanDraft: jest.fn(
      async (input: {
        studentId: string;
        title: string;
        weekStart: string;
        rationale: string | null;
        origin: 'agent' | 'manual';
        modelMeta: Record<string, unknown> | null;
        items: Parameters<typeof validatePlanItems>[0];
        dailyMinutes: number;
        daysOff: number[];
      }) => {
        const items = validatePlanItems(input.items, input.weekStart, {
          dailyMinutes: input.dailyMinutes,
          daysOff: input.daysOff,
        });
        return {
          id: 'plan-1',
          studentId: input.studentId,
          title: input.title,
          weekStart: input.weekStart,
          status: 'draft' as const,
          origin: input.origin,
          rationale: input.rationale,
          modelMeta: input.modelMeta,
          createdAt: new Date(),
          updatedAt: new Date(),
          items: items.map((item, index) => ({
            ...item,
            id: `item-${index}`,
            planId: 'plan-1',
            topic: item.topic ?? null,
            kind: item.kind ?? ('study' as const),
            taskId: null,
            sortOrder: item.sortOrder ?? index,
          })),
        };
      },
    ),
    getToolTasks: jest.fn(async () => []),
    getToolStudyStats: jest.fn(async () => ({
      totalMinutes: 0,
      todayMinutes: 0,
      targetMinutes: null,
      streakDays: 0,
    })),
  };
}

function buildUseCase(
  agent: ReturnType<typeof agentStub>,
  workspace = workspaceStub(),
) {
  const exams = {
    getStudentExamSignals: jest.fn(async () => ({
      attempts: 1,
      averagePercent: 40,
      lastScore: 40,
      topicAccuracy: [
        { topic: 'معادله درجه دو', correctRate: 0.4, answered: 5 },
      ],
    })),
    getNextExamForStudent: jest.fn(async () => null),
  };
  const profiles = {
    getProfile: jest.fn(async () => ({
      student: { grade: 10, track: null, subjects: ['math'] },
    })),
  };
  return {
    useCase: new GenerateStudyPlanUseCase(
      workspace as never,
      exams as never,
      profiles as never,
      agent as never,
      [] as never,
    ),
    workspace,
  };
}

const agentOutput = JSON.stringify({
  weekStart: WEEK,
  title: 'برنامه هفته',
  rationale: 'بر اساس نقاط ضعف',
  items: [
    {
      day: WEEK,
      subject: 'math',
      topic: 'معادله درجه دو',
      title: 'مرور معادله',
      durationMinutes: 45,
    },
  ],
});

describe('GenerateStudyPlanUseCase', () => {
  it('persists a validated agent draft', async () => {
    const { useCase, workspace } = buildUseCase(agentStub(agentOutput));
    const result = await useCase.execute(user, {
      weekStart: WEEK,
      dailyMinutes: 60,
      daysOff: [5],
    });
    expect(result.fallback).toBe(false);
    expect(result.plan.items).toHaveLength(1);
    expect(result.plan.modelMeta).toMatchObject({ model: 'fake-model' });
    expect(workspace.createPlanDraft).toHaveBeenCalledTimes(1);
  });

  it('falls back to a rule-based draft when the LLM fails', async () => {
    const { useCase } = buildUseCase(agentStub(null));
    const result = await useCase.execute(user, {
      weekStart: WEEK,
      dailyMinutes: 90,
      daysOff: [5],
    });
    expect(result.fallback).toBe(true);
    expect(result.plan.modelMeta).toMatchObject({ model: 'rule-based' });
    expect(result.plan.items.length).toBeGreaterThan(0);
    expect(result.plan.items.every((item) => item.durationMinutes <= 30)).toBe(
      true,
    );
  });

  it('applies a plan once and creates one task per item', async () => {
    let created = 0;
    const repository = new InMemoryStudyPlanRepository(async () => {
      created += 1;
      return { id: `task-${created}` };
    });
    const draft = await repository.createDraft({
      id: 'plan-1',
      studentId: user.id,
      title: 'برنامه',
      weekStart: WEEK,
      origin: 'agent',
      rationale: null,
      modelMeta: null,
      items: [
        {
          day: WEEK,
          subject: 'math',
          title: 'تمرین',
          durationMinutes: 30,
        },
      ],
    });
    expect(draft.status).toBe('draft');
    const useCaseApply = new ApplyStudyPlanUseCase(repository);
    const first = await useCaseApply.execute(user, draft.id);
    const second = await useCaseApply.execute(user, draft.id);
    expect(first.status).toBe('active');
    expect(second.status).toBe('active');
    expect(created).toBe(1);
    expect(second.items[0]?.taskId).toBe('task-1');
  });
});
