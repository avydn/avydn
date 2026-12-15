import { z } from 'zod';
import {
  validatePlanItems,
  type PlanConstraints,
  type StudyPlanItemInput,
} from './study-plan';
import { WorkspaceDomainError } from './workspace.errors';

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const agentPlanSchema = z.object({
  title: z.string().min(2).max(120),
  rationale: z.string().max(2000).nullable().optional(),
  items: z
    .array(
      z.object({
        day: z.string().regex(DAY_KEY_RE),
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
});

export type AgentPlanDraft = {
  title: string;
  rationale: string | null;
  items: StudyPlanItemInput[];
};

/** Validate the LLM JSON output; repair only safe coercions. */
export function parseAgentPlan(
  raw: string,
  weekStart: string,
  constraints: PlanConstraints,
): AgentPlanDraft {
  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    throw new WorkspaceDomainError('VALIDATION', 'خروجی برنامه نامعتبر است.');
  }
  const parsed = agentPlanSchema.safeParse(decoded);
  if (!parsed.success) {
    throw new WorkspaceDomainError('VALIDATION', 'خروجی برنامه نامعتبر است.');
  }
  return {
    title: parsed.data.title.trim(),
    rationale: parsed.data.rationale?.trim() || null,
    items: validatePlanItems(parsed.data.items, weekStart, constraints),
  };
}
