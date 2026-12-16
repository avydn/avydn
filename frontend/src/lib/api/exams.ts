import { api, getApiErrorCode, getApiErrorMessage } from "@/lib/api/client";
import { readSession } from "@/lib/auth/storage";
import {
  ExamError,
  type AttemptAnswerDraft,
  type CreateExamInput,
  type CreateQuestionInput,
  type Exam,
  type ExamAnalysisView,
  type ExamAttemptList,
  type ExamAttemptView,
  type ExamQuota,
  type ExamResultView,
  type StudentExamAnalytics,
  type TakerExam,
  type GenerateExamInput,
  type QuestionBankList,
  type QuestionBankItem,
  type QuestionDifficulty,
  type QuestionType,
  type UpdateQuestionInput,
} from "@/lib/exams/types";

function requireSession() {
  const session = readSession();
  if (!session) {
    throw new ExamError("UNAUTHORIZED", "لطفاً دوباره وارد شوید.");
  }
  return session;
}

function toExamError(error: unknown, fallback: string): ExamError {
  if (error instanceof ExamError) return error;
  const code = getApiErrorCode(error) ?? "VALIDATION";
  const message = getApiErrorMessage(error) ?? fallback;
  return new ExamError(code, message);
}

export async function listQuestionBank(query: {
  grade?: number;
  subject?: string;
  topic?: string;
  difficulty?: QuestionDifficulty;
  type?: QuestionType;
  q?: string;
  page?: number;
  pageSize?: number;
  scope?: "all" | "mine" | "shared" | "catalog";
  includeInactive?: boolean;
} = {}): Promise<QuestionBankList> {
  requireSession();
  try {
    const params: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === "") continue;
      params[key] = value;
    }
    const { data } = await api.get<QuestionBankList>("/question-bank", {
      params,
    });
    return data;
  } catch (error) {
    throw toExamError(error, "بارگذاری بانک سوال ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function listQuestionTopics(query: {
  grade?: number;
  subject?: string;
} = {}): Promise<string[]> {
  requireSession();
  try {
    const { data } = await api.get<{ topics: string[] }>("/question-bank/topics", {
      params: query,
    });
    return data.topics;
  } catch (error) {
    throw toExamError(error, "بارگذاری مباحث ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getQuestion(id: string): Promise<QuestionBankItem> {
  requireSession();
  try {
    const { data } = await api.get<QuestionBankItem>(`/question-bank/${id}`);
    return data;
  } catch (error) {
    throw toExamError(error, "بارگذاری سوال ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function createQuestion(
  input: CreateQuestionInput,
): Promise<QuestionBankItem> {
  requireSession();
  try {
    const { data } = await api.post<QuestionBankItem>("/question-bank", input);
    return data;
  } catch (error) {
    throw toExamError(error, "ثبت سوال ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function updateQuestion(
  id: string,
  input: UpdateQuestionInput,
): Promise<QuestionBankItem> {
  requireSession();
  try {
    const { data } = await api.patch<QuestionBankItem>(
      `/question-bank/${id}`,
      input,
    );
    return data;
  } catch (error) {
    throw toExamError(error, "ویرایش سوال ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function deleteQuestion(id: string): Promise<void> {
  requireSession();
  try {
    await api.delete(`/question-bank/${id}`);
  } catch (error) {
    throw toExamError(error, "حذف سوال ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function listExams(query: {
  studentId?: string;
  status?: string;
} = {}): Promise<Exam[]> {
  requireSession();
  try {
    const { data } = await api.get<{ items: Exam[] }>("/exams", { params: query });
    return data.items;
  } catch (error) {
    throw toExamError(error, "بارگذاری آزمون‌ها ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getExamQuota(): Promise<ExamQuota> {
  requireSession();
  try {
    const { data } = await api.get<ExamQuota>("/exams/quota");
    return data;
  } catch (error) {
    throw toExamError(error, "بارگذاری سهمیه آزمون ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function createExam(input: CreateExamInput): Promise<Exam> {
  requireSession();
  try {
    const { data } = await api.post<Exam>("/exams", input);
    return data;
  } catch (error) {
    throw toExamError(error, "ساخت آزمون ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function generateExam(input: GenerateExamInput): Promise<Exam> {
  requireSession();
  try {
    const { data } = await api.post<Exam>("/exams/generate", input);
    return data;
  } catch (error) {
    throw toExamError(error, "تولید آزمون ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getExam(id: string): Promise<Exam> {
  requireSession();
  try {
    const { data } = await api.get<Exam>(`/exams/${id}`);
    return data;
  } catch (error) {
    throw toExamError(error, "بارگذاری آزمون ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function deleteExam(id: string): Promise<void> {
  requireSession();
  try {
    await api.delete(`/exams/${id}`);
  } catch (error) {
    throw toExamError(error, "حذف آزمون ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function downloadExamPdf(id: string): Promise<Blob> {
  requireSession();
  try {
    const { data } = await api.get<Blob>(`/exams/${id}/pdf`, {
      responseType: "blob",
    });
    return data;
  } catch (error) {
    throw toExamError(error, "دانلود PDF ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function listAvailableExams(): Promise<TakerExam[]> {
  requireSession();
  try {
    const { data } = await api.get<{ items: TakerExam[] }>("/exams/available");
    return data.items;
  } catch (error) {
    throw toExamError(error, "بارگذاری آزمون‌های قابل شرکت ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function startExamAttempt(examId: string): Promise<ExamAttemptView> {
  requireSession();
  try {
    const { data } = await api.post<ExamAttemptView>(
      `/exams/${examId}/attempts`,
    );
    return data;
  } catch (error) {
    throw toExamError(error, "شروع آزمون ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getExamAttempt(
  attemptId: string,
): Promise<ExamAttemptView> {
  requireSession();
  try {
    const { data } = await api.get<ExamAttemptView>(
      `/exams/attempts/${attemptId}`,
    );
    return data;
  } catch (error) {
    throw toExamError(error, "بارگذاری تلاش آزمون ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function saveExamAnswers(
  attemptId: string,
  answers: AttemptAnswerDraft[],
): Promise<{ answersSavedAt: string }> {
  requireSession();
  try {
    const { data } = await api.patch<{ answersSavedAt: string }>(
      `/exams/attempts/${attemptId}`,
      { answers },
    );
    return data;
  } catch (error) {
    throw toExamError(error, "ذخیره پاسخ‌ها ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function submitExamAttempt(
  attemptId: string,
): Promise<ExamResultView> {
  requireSession();
  try {
    const { data } = await api.post<ExamResultView>(
      `/exams/attempts/${attemptId}/submit`,
    );
    return data;
  } catch (error) {
    throw toExamError(error, "ارسال آزمون ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getExamAttemptResult(
  attemptId: string,
): Promise<ExamResultView> {
  requireSession();
  try {
    const { data } = await api.get<ExamResultView>(
      `/exams/attempts/${attemptId}/result`,
    );
    return data;
  } catch (error) {
    throw toExamError(error, "بارگذاری نتیجه آزمون ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function listExamAttempts(
  examId: string,
  page = 1,
  pageSize = 20,
): Promise<ExamAttemptList> {
  requireSession();
  try {
    const { data } = await api.get<ExamAttemptList>(
      `/exams/${examId}/attempts`,
      { params: { page, pageSize } },
    );
    return data;
  } catch (error) {
    throw toExamError(error, "بارگذاری شرکت\u200cکنندگان ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getExamAnalysis(examId: string): Promise<ExamAnalysisView> {
  requireSession();
  try {
    const { data } = await api.get<ExamAnalysisView>(
      `/exams/${examId}/analysis`,
    );
    return data;
  } catch (error) {
    throw toExamError(error, "بارگذاری تحلیل آزمون ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getStudentExamAnalytics(query: {
  studentId?: string;
  from?: string;
  to?: string;
} = {}): Promise<StudentExamAnalytics> {
  requireSession();
  try {
    const { data } = await api.get<StudentExamAnalytics>("/exams/analytics", {
      params: query,
    });
    return data;
  } catch (error) {
    throw toExamError(error, "بارگذاری تحلیل عملکرد ناموفق بود. دوباره تلاش کنید.");
  }
}
