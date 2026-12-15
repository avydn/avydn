export type StudyPlanStatus = "draft" | "active" | "archived";
export type StudyPlanItemKind = "study" | "homework" | "exam";

export type StudyPlanItem = {
  id: string;
  day: string;
  subject: string;
  topic: string | null;
  title: string;
  durationMinutes: number;
  kind: StudyPlanItemKind;
  taskId: string | null;
  sortOrder: number;
};

export type StudyPlan = {
  id: string;
  title: string;
  weekStart: string;
  status: StudyPlanStatus;
  origin: "agent" | "manual";
  rationale: string | null;
  modelMeta: Record<string, unknown> | null;
  items: StudyPlanItem[];
};

export type GeneratedStudyPlan = StudyPlan & { fallback: boolean };

export type GeneratePlanInput = {
  weekStart?: string;
  dailyMinutes?: number;
  daysOff?: number[];
  focusSubjects?: string[];
  preferences?: { examSoon?: boolean; includeReview?: boolean };
};

export type PlanItemInput = {
  id?: string;
  day: string;
  subject: string;
  topic?: string | null;
  title: string;
  durationMinutes: number;
  kind?: StudyPlanItemKind;
  sortOrder?: number;
};

export class PlannerError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "PlannerError";
    this.code = code;
  }
}
