import type { Grade, SubjectId } from "@/lib/auth/types";

export type SubjectScore = {
  subject: SubjectId;
  score: number;
  peerAverage: number;
};

export type WeeklyPoint = {
  weekLabel: string;
  score: number;
  peerAverage: number;
};

export type TopicMastery = {
  id: string;
  subject: SubjectId;
  topic: string;
  mastery: number;
  trend: "up" | "down" | "flat";
  suggestion: string;
  chatPrompt: string;
};

export type StudyFocus = {
  id: string;
  subject: SubjectId;
  title: string;
  durationMinutes: number;
  reason: string;
};

export type ActivityItem = {
  id: string;
  type: "chat" | "quiz" | "review";
  title: string;
  subject?: SubjectId;
  at: string;
  href?: string;
};

export type StudentDashboardData = {
  studentId: string;
  grade?: Grade;
  streakDays: number;
  questionsThisWeek: number;
  overallScore: number;
  peerOverallAverage: number;
  weeklyDelta: number;
  subjectScores: SubjectScore[];
  weeklyTrend: WeeklyPoint[];
  weakTopics: TopicMastery[];
  strongTopics: TopicMastery[];
  studyPlan: StudyFocus[];
  recentActivity: ActivityItem[];
  generatedAt: string;
};

export type LinkedChild = {
  id: string;
  fullName: string;
  grade?: Grade;
  inviteCode: string;
};

export type ParentAlert = {
  id: string;
  severity: "info" | "attention" | "urgent";
  title: string;
  body: string;
  subject?: SubjectId;
  at: string;
};

export type WeeklyReport = {
  weekLabel: string;
  summary: string;
  highlights: string[];
  focusAreas: string[];
  /** Download filename from the weekly report PDF endpoint. */
  fileName: string;
};

export type CheckInQuestion = {
  id: string;
  question: string;
  hint: string;
  relatedSubject?: SubjectId;
};

export type ParentDashboardData = {
  parentId: string;
  child: LinkedChild;
  streakDays: number;
  questionsThisWeek: number;
  overallScore: number;
  peerOverallAverage: number;
  weeklyDelta: number;
  subjectScores: SubjectScore[];
  weeklyTrend: WeeklyPoint[];
  weakTopics: TopicMastery[];
  strongTopics: TopicMastery[];
  alerts: ParentAlert[];
  weeklyReport: WeeklyReport;
  checkInQuestions: CheckInQuestion[];
  recentActivity: ActivityItem[];
  generatedAt: string;
};

export type DashboardErrorCode = "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND";

export class DashboardError extends Error {
  code: DashboardErrorCode;

  constructor(code: DashboardErrorCode, message: string) {
    super(message);
    this.name = "DashboardError";
    this.code = code;
  }
}
