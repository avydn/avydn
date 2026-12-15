export type RankEstimateEnabled = {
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
  factors: Array<{ id: string; weight: number; value: number }>;
  generatedAt: string;
};

export type RankEstimateDisabled = {
  enabled: false;
  reason: "disabled" | "insufficient_data";
  required: Record<string, number>;
};

export type RankEstimate = RankEstimateEnabled | RankEstimateDisabled;

export type ReportExam = {
  attemptId: string;
  title: string;
  subject: string;
  score: number;
  maxScore: number;
  percent: number;
  at: string;
};

export type ReportCard = {
  student: {
    id: string;
    fullName: string;
    grade: number | null;
    track: string | null;
  };
  period: { from: string; to: string; label: string };
  exams: ReportExam[];
  subjects: Array<{
    subject: string;
    averagePercent: number;
    attempts: number;
    trend: "up" | "down" | "flat";
  }>;
  study: {
    totalMinutes: number;
    dailyAverage: number;
    activeDays: number;
    targetMinutes: number | null;
  };
  topics: { strong: string[]; weak: string[] };
  rank: RankEstimate | null;
  generatedAt: string;
};

export class ReportsError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ReportsError";
    this.code = code;
  }
}
