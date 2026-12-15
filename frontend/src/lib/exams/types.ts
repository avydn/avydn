export type QuestionType = "multiple_choice" | "essay";
export type QuestionDifficulty = "easy" | "medium" | "hard" | "konkoor";
export type QuestionVisibility = "catalog" | "shared" | "private";
export type QuestionScope = "all" | "mine" | "shared" | "catalog";
export type ExamStatus = "draft" | "ready" | "archived";
export type ExamAccess = "owner" | "cohort" | "public";

export type QuestionChoice = {
  key: string;
  text: string;
};

export type QuestionBankItem = {
  id: string;
  type: QuestionType;
  difficulty: QuestionDifficulty;
  grade: number;
  subject: string;
  topic: string;
  stem: string;
  choices: QuestionChoice[] | null;
  correctKey: string | null;
  essayRubric: string | null;
  source: string;
  year: number | null;
  ownerUserId: string | null;
  visibility: QuestionVisibility;
  isActive: boolean;
  canEdit: boolean;
};

export type QuestionBankList = {
  items: QuestionBankItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type ExamQuestion = {
  id: string;
  questionId: string;
  sortOrder: number;
  points: number;
  question: QuestionBankItem;
};

export type Exam = {
  id: string;
  creatorUserId: string;
  ownerStudentId: string | null;
  title: string;
  grade: number;
  subject: string;
  topic: string | null;
  difficulty: QuestionDifficulty | null;
  status: ExamStatus;
  questionCount: number;
  includeAnswerKey: boolean;
  access: ExamAccess;
  durationMinutes: number | null;
  createdAt: string;
  updatedAt: string;
  questions?: ExamQuestion[];
};

export type ExamQuota = {
  month: string;
  used: number;
  limit: number | null;
  unlimited: boolean;
};

export type TakerQuestion = {
  id: string;
  sortOrder: number;
  points: number;
  type: QuestionType;
  difficulty: QuestionDifficulty;
  stem: string;
  choices: QuestionChoice[];
};

export type TakerExam = {
  id: string;
  title: string;
  subject: string;
  topic: string | null;
  grade: number;
  durationMinutes: number | null;
  questionCount: number;
  questions: TakerQuestion[];
};

export type AttemptAnswerDraft = {
  examQuestionId: string;
  selectedKey: string | null;
  essayText: string | null;
};

export type ExamAttemptView = {
  id: string;
  examId: string;
  status: "in_progress" | "submitted" | "graded";
  startedAt: string;
  durationSeconds: number | null;
  exam: TakerExam;
  questions: TakerQuestion[];
  answers: AttemptAnswerDraft[];
  answersSavedAt: string | null;
};

export type ExamResultQuestion = {
  examQuestionId: string;
  sortOrder: number;
  stem: string;
  type: QuestionType;
  points: number;
  selectedKey: string | null;
  correctKey: string | null;
  essayText: string | null;
  isCorrect: boolean | null;
  awardedPoints: number | null;
  grader: string | null;
  explanation: string | null;
};

export type ExamResultView = {
  attemptId: string;
  examTitle: string;
  status: "submitted" | "graded";
  score: number;
  maxScore: number;
  percent: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  essayPending: boolean;
  durationSeconds: number | null;
  submittedAt: string | null;
  questions: ExamResultQuestion[];
  topicBreakdown: Array<{
    topic: string;
    correct: number;
    total: number;
    percent: number;
  }>;
};

export type ExamParticipant = {
  attemptId: string;
  studentId: string;
  studentName: string;
  status: string;
  score: number | null;
  maxScore: number;
  percent: number;
  submittedAt: string | null;
  durationSeconds: number | null;
};

export type ExamAttemptList = {
  items: ExamParticipant[];
  page: number;
  pageSize: number;
  total: number;
};

export type ExamAnalysisView = {
  exam: {
    id: string;
    title: string;
    questionCount: number;
    attemptCount: number;
    averagePercent: number;
  };
  scoreDistribution: Array<{ bucket: string; count: number }>;
  questions: Array<{
    examQuestionId: string;
    sortOrder: number;
    stem: string;
    type: string;
    points: number;
    answered: number;
    correct: number;
    blank: number;
    correctRate: number;
    choices: Array<{ key: string; count: number; isCorrect: boolean }>;
    misconception: string | null;
  }>;
  topics: Array<{ topic: string; correctRate: number; answered: number }>;
  timeline: Array<{ date: string; attempts: number; averagePercent: number }>;
};

export type StudentExamAnalytics = {
  studentId: string;
  from: string;
  to: string;
  completedCount: number;
  attemptCount: number;
  averagePercent: number;
  trend: Array<{
    attemptId: string;
    examTitle: string;
    subject: string;
    date: string;
    score: number;
    maxScore: number;
    percent: number;
  }>;
  subjects: Array<{ subject: string; averagePercent: number; attempts: number }>;
  topics: Array<{ topic: string; correctRate: number; answered: number }>;
  timePerQuestionSeconds: number;
  generatedAt: string;
};

export type CreateExamInput = {
  title: string;
  grade: number;
  subject: string;
  topic?: string | null;
  difficulty?: QuestionDifficulty | null;
  questionIds: string[];
  includeAnswerKey?: boolean;
  access?: ExamAccess;
  durationMinutes?: number | null;
  studentId?: string;
};

export type CreateQuestionInput = {
  type: QuestionType;
  difficulty: QuestionDifficulty;
  grade: number;
  subject: string;
  topic: string;
  stem: string;
  choices?: QuestionChoice[] | null;
  correctKey?: string | null;
  essayRubric?: string | null;
  source?: string | null;
  year?: number | null;
  visibility?: QuestionVisibility;
  isActive?: boolean;
};

export type UpdateQuestionInput = Partial<CreateQuestionInput>;

export type GenerateExamInput = {
  title: string;
  grade: number;
  subject: string;
  topic?: string | null;
  difficulty?: QuestionDifficulty | null;
  types?: QuestionType[];
  count: number;
  includeAnswerKey?: boolean;
  access?: ExamAccess;
  durationMinutes?: number | null;
  studentId?: string;
};

export class ExamError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ExamError";
    this.code = code;
  }
}

export const DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
  easy: "آسان",
  medium: "متوسط",
  hard: "دشوار",
  konkoor: "کنکوری",
};

export const TYPE_LABELS: Record<QuestionType, string> = {
  multiple_choice: "چندگزینه‌ای",
  essay: "تشریحی",
};

export const ACCESS_LABELS: Record<ExamAccess, string> = {
  owner: "خصوصی",
  cohort: "همپایه",
  public: "همگانی",
};

export const STATUS_LABELS: Record<ExamStatus, string> = {
  draft: "پیش‌نویس",
  ready: "آماده",
  archived: "آرشیو",
};

export const VISIBILITY_LABELS: Record<QuestionVisibility, string> = {
  catalog: "بانک رسمی",
  shared: "اشتراک با معلمان",
  private: "فقط خودم",
};

export function canManageQuestionBank(
  role: string | undefined,
): boolean {
  return (
    role === "teacher" ||
    role === "school_admin" ||
    role === "platform_admin"
  );
}

export function canWriteOfficialCatalog(role: string | undefined): boolean {
  return role === "school_admin" || role === "platform_admin";
}
