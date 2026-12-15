/**
 * Desktop widget contract. Mirrors docs/roadmap/student-panel/03-api-contracts.md
 * and the backend whitelist in analytics/domain/dashboard-prefs.ts.
 */

export const WIDGET_IDS = [
  "greeting",
  "studyToday",
  "todayTasks",
  "activePlan",
  "weakTopics",
  "nextExam",
  "lastExamScore",
  "rankEstimate",
  "weeklyTrend",
  "tutorQuickAsk",
  "messagesUnread",
] as const;

export type WidgetId = (typeof WIDGET_IDS)[number];

export const WIDGET_LABELS: Record<WidgetId, string> = {
  greeting: "خوش‌آمد",
  studyToday: "مطالعه امروز",
  todayTasks: "تسک‌های امروز",
  activePlan: "برنامه فعال",
  weakTopics: "مباحث ضعیف",
  nextExam: "آزمون بعدی",
  lastExamScore: "نمره آخرین آزمون",
  rankEstimate: "تخمین رتبه",
  weeklyTrend: "روند هفتگی",
  tutorQuickAsk: "پرسش سریع از معلم",
  messagesUnread: "پیام‌های خوانده‌نشده",
};

export type WidgetAvailability = "ok" | "unavailable";

export type DashboardWidgetPref = {
  id: WidgetId;
  visible: boolean;
  order: number;
};

export type DashboardPrefs = {
  version: 1;
  widgets: DashboardWidgetPref[];
};

export const DEFAULT_DASHBOARD_PREFS: DashboardPrefs = {
  version: 1,
  widgets: WIDGET_IDS.map((id, order) => ({ id, visible: true, order })),
};

export type TopicMasteryView = {
  id: string;
  subject: string;
  topic: string;
  mastery: number;
  trend: "up" | "down" | "flat";
};

export type PlanItemView = {
  id: string;
  day: string;
  subject: string;
  topic: string | null;
  title: string;
  durationMinutes: number;
  kind: string;
  taskId: string | null;
  sortOrder: number;
};

export type TaskSummaryView = {
  id: string;
  title: string;
  subject: string;
  dueDate: string;
  estimatedMinutes: number;
  priority: string;
  status: string;
  kind: string;
};

export type RankEstimateView =
  | {
      enabled: true;
      official: false;
      disclaimer: string;
      traz: number;
      trazRange: [number, number];
      percentile: number;
      rank: number;
      rankRange: [number, number];
      cohortSize: number;
      confidence: "low" | "medium" | "high";
      sample: { attempts: number; questions: number; studyDays: number };
      factors: { id: string; weight: number; value: number }[];
      generatedAt: string;
    }
  | {
      enabled: false;
      reason: "disabled" | "insufficient_data";
      required: Record<string, number>;
    };

export type DesktopWidgets = {
  greeting: { streakDays: number; overallScore: number; weeklyDelta: number };
  studyToday: {
    minutes: number;
    targetMinutes: number | null;
    weekMinutes: number;
  } | null;
  todayTasks: {
    items: TaskSummaryView[];
    overdue: number;
    estimatedMinutesToday: number;
  } | null;
  activePlan: {
    planId: string;
    title: string;
    itemsToday: PlanItemView[];
  } | null;
  weakTopics: TopicMasteryView[];
  nextExam: {
    examId: string;
    title: string;
    subject: string;
    startsAt: string | null;
  } | null;
  lastExamScore: {
    attemptId: string;
    examTitle: string;
    score: number;
    maxScore: number;
    at: string;
  } | null;
  rankEstimate: RankEstimateView | null;
  weeklyTrend: { weekLabel: string; score: number; peerAverage: number }[];
  tutorQuickAsk: { suggestedPrompts: string[] };
  messagesUnread: number;
};

export type DesktopResponse = {
  student: {
    id: string;
    fullName: string;
    grade: number | null;
    track: string | null;
  };
  prefs: DashboardPrefs;
  widgets: DesktopWidgets;
  availability: Record<WidgetId, WidgetAvailability>;
  generatedAt: string;
};

export type DesktopErrorCode = "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "VALIDATION";

export class DesktopError extends Error {
  code: DesktopErrorCode;

  constructor(code: DesktopErrorCode, message: string) {
    super(message);
    this.name = "DesktopError";
    this.code = code;
  }
}

export function normalizePrefs(prefs: DashboardPrefs): DashboardPrefs {
  const known = new Set<string>(WIDGET_IDS);
  const seen = new Set<string>();
  const widgets: DashboardWidgetPref[] = [];

  for (const widget of [...prefs.widgets].sort((a, b) => a.order - b.order)) {
    if (!known.has(widget.id) || seen.has(widget.id)) continue;
    seen.add(widget.id);
    widgets.push({ ...widget });
  }
  for (const id of WIDGET_IDS) {
    if (!seen.has(id)) widgets.push({ id, visible: true, order: widgets.length });
  }
  return {
    version: 1,
    widgets: widgets.map((widget, order) => ({ ...widget, order })),
  };
}
