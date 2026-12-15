import type { SubjectId } from "@/lib/auth/types";

export type MessageRole = "user" | "assistant" | "system";

export type ChatCitation = {
  documentId: string;
  title: string;
  page: number | null;
  score: number;
};

export type ChatAgentMeta = {
  model?: string;
  steps?: number;
  tools?: string[];
  latencyMs?: number;
};

export type ChatMessageMeta = {
  citations?: ChatCitation[];
  agent?: ChatAgentMeta;
};

export type ChatToolStatus = {
  name: string;
  status: "start" | "done";
};

export type OcrStatus = "pending" | "processing" | "ok" | "failed";

export type ChatAttachment = {
  id: string;
  mime: string;
  sizeBytes: number;
  signedUrl: string | null;
  ocrStatus: OcrStatus;
  ocrAttempts?: number;
  ocrErrorCode?: string | null;
};

export type ChatMessage = {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: string;
  attachments?: ChatAttachment[];
  metaJson?: ChatMessageMeta | null;
};

export type Conversation = {
  id: string;
  userId: string;
  subject: SubjectId;
  title: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
};

export type ConversationSummary = {
  id: string;
  subject: SubjectId;
  title: string;
  preview: string;
  updatedAt: string;
  messageCount: number;
  archivedAt: string | null;
};

export type ConversationPage = {
  items: ConversationSummary[];
  total: number;
  page: number;
  pageSize: number;
};

export type DailyUsage = {
  date: string;
  used: number;
  limit: number;
  planCode: string;
  status?: "free" | "active" | "expired";
  endsAt?: string | null;
  expiringSoon?: boolean;
};

export function isFreeQuota(usage: DailyUsage | null): boolean {
  if (!usage) return true;
  if (usage.status) return usage.status !== "active";
  return usage.planCode === "free";
}

export function needsRenewalCta(usage: DailyUsage | null): boolean {
  if (!usage) return true;
  return usage.status === "expired" || usage.expiringSoon === true || usage.planCode === "free";
}

export type CreateConversationInput = {
  subject: SubjectId;
  firstMessage?: string;
};

export type SendMessageInput = {
  conversationId: string;
  content: string;
  attachmentIds?: string[];
};

export type UploadedAttachment = {
  id: string;
  mime: string;
  sizeBytes: number;
  signedUrl: string;
  ocrStatus: OcrStatus;
  ocrAttempts: number;
};

export type OcrStatusView = {
  attachmentId: string;
  conversationId: string;
  status: OcrStatus;
  attempts: number;
  errorCode: string | null;
  jobId: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
};

export type ChatErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "DAILY_LIMIT"
  | "EMPTY"
  | "LLM_UNAVAILABLE"
  | "STORAGE_UNAVAILABLE"
  | "RATE_LIMIT";

export class ChatError extends Error {
  code: ChatErrorCode;

  constructor(code: ChatErrorCode, message: string) {
    super(message);
    this.name = "ChatError";
    this.code = code;
  }
}

export const FREE_DAILY_QUESTION_LIMIT = 10;

const DEFAULT_PROMPTS = [
  "این مبحث کتاب را قدم‌به‌قدم مرور کنیم.",
  "یک تمرین مرتبط با درس امروز بده و راهنمایی کن.",
  "نکته‌های مهم این فصل را خلاصه کن، نه جواب آماده.",
];

const SUBJECT_PROMPTS: Partial<Record<SubjectId, string[]>> = {
  math: [
    "معادله درجه دو رو چطور حل کنم؟",
    "فرق بین محیط و مساحت چیه؟",
    "برای حل مسئله نسبت و تناسب راهنمایی می‌خواهم.",
  ],
  science: [
    "فتوسنتز دقیقاً چه مراحلی دارد؟",
    "تفاوت سلول گیاهی و جانوری چیست؟",
    "چرخه آب را مرحله‌به‌مرحله توضیح بده.",
  ],
  physics: [
    "قانون دوم نیوتن را با مثال توضیح بده.",
    "انرژی پتانسیل و جنبشی چه فرقی دارند؟",
    "مدار الکتریکی سری و موازی را مقایسه کن.",
  ],
  chemistry: [
    "جدول تناوبی را چطور بخوانم؟",
    "تفاوت پیوند یونی و کووالانسی چیست؟",
    "تعادل شیمیایی را ساده توضیح بده.",
  ],
  biology: [
    "ساختار DNA را ساده توضیح بده.",
    "تفاوت میتوز و میوز چیست؟",
    "چرخه کربن را مرحله‌به‌مرحله بگو.",
  ],
  persian: [
    "آرایه‌های ادبی این بیت را پیدا کنیم؟",
    "چطور خلاصه درس را بنویسم؟",
    "معنی این شعر را گام‌به‌گام بگو.",
  ],
  arabic: [
    "صرف فعل ماضی را تمرین کنیم.",
    "تفاوت اسم فاعل و مفعول چیست؟",
    "این جمله را تجزیه و ترکیب کنیم.",
  ],
  english: [
    "Present perfect را با مثال توضیح بده.",
    "چطور پاراگراف انگلیسی بنویسم؟",
    "فرق between و among چیست؟",
  ],
  history: [
    "علل انقلاب مشروطه را مرور کنیم.",
    "تفاوت دوره قاجار و پهلوی چیست؟",
    "یک خط زمانی از این درس بسازیم.",
  ],
  geography: [
    "اقلیم‌های ایران را مقایسه کنیم.",
    "فرق آب و هوا و اقلیم چیست؟",
    "نقشه را چطور بخوانم؟",
  ],
};

/** پیشنهادهای شروع گفتگو بر اساس درس */
export function getSuggestedPrompts(subject: SubjectId): string[] {
  return SUBJECT_PROMPTS[subject] ?? DEFAULT_PROMPTS;
}

/** @deprecated Prefer getSuggestedPrompts — kept for callers that need a map */
export const SUGGESTED_PROMPTS: Partial<Record<SubjectId, string[]>> = SUBJECT_PROMPTS;
