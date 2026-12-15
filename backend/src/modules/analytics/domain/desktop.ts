import type { WidgetId } from './dashboard-prefs';
import type { DashboardPrefs } from './dashboard-prefs';

export type WidgetAvailability = 'ok' | 'unavailable';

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

export type TopicMasteryView = {
  id: string;
  subject: string;
  topic: string;
  mastery: number;
  trend: 'up' | 'down' | 'flat';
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
      confidence: 'low' | 'medium' | 'high';
      sample: { attempts: number; questions: number; studyDays: number };
      factors: { id: string; weight: number; value: number }[];
      generatedAt: string;
    }
  | {
      enabled: false;
      reason: 'disabled' | 'insufficient_data';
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

export function unavailableWidgets(): Record<WidgetId, WidgetAvailability> {
  return {
    greeting: 'unavailable',
    studyToday: 'unavailable',
    todayTasks: 'unavailable',
    activePlan: 'unavailable',
    weakTopics: 'unavailable',
    nextExam: 'unavailable',
    lastExamScore: 'unavailable',
    rankEstimate: 'unavailable',
    weeklyTrend: 'unavailable',
    tutorQuickAsk: 'unavailable',
    messagesUnread: 'unavailable',
  };
}
