import { AiTutorDomainError } from '../../domain/ai-tutor.errors';
import { dateToDayKey } from '../../domain/quota-day';

export const FREE_DAILY_QUESTION_LIMIT = 10;

export type MessageRole = 'user' | 'assistant' | 'system';

export type OcrStatus = 'pending' | 'processing' | 'ok' | 'failed';

export type MessageAttachmentRecord = {
  id: string;
  conversationId: string;
  messageId: string | null;
  objectKey: string;
  mime: string;
  sizeBytes: number;
  ocrText: string | null;
  ocrStatus: OcrStatus;
  ocrAttempts: number;
  ocrErrorCode: string | null;
  ocrJobId: string | null;
  ocrStartedAt: Date | null;
  ocrFinishedAt: Date | null;
  createdAt: Date;
  signedUrl?: string;
};

export type ChatMessageRecord = {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  metaJson?: unknown;
  createdAt: Date;
  attachments: MessageAttachmentRecord[];
};

export type ConversationRecord = {
  id: string;
  studentId: string;
  subject: string;
  title: string;
  archivedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  lastMessageAt: Date;
  messages: ChatMessageRecord[];
};

export type ConversationSummaryRecord = {
  id: string;
  subject: string;
  title: string;
  preview: string;
  updatedAt: Date;
  messageCount: number;
  archivedAt: Date | null;
};

export type ListConversationsQuery = {
  q?: string;
  page?: number;
  pageSize?: number;
  archived?: boolean;
};

export type ListConversationsResult = {
  items: ConversationSummaryRecord[];
  total: number;
  page: number;
  pageSize: number;
};

export type DailyUsageRecord = {
  date: string;
  used: number;
  limit: number;
  planCode?: string;
  status?: 'free' | 'active' | 'expired';
  endsAt?: string | null;
  expiringSoon?: boolean;
};

export type QuotaConsumeInput = {
  userId: string;
  day: Date;
  limit: number;
  canUpgrade?: boolean;
};

export type NewMessageInput = {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: Date;
  metaJson?: unknown;
};

export type CreateConversationRecord = {
  id: string;
  studentId: string;
  subject: string;
  title: string;
  createdAt: Date;
  lastMessageAt: Date;
  messages: NewMessageInput[];
  quota?: QuotaConsumeInput;
};

export type AppendTurnRecord = {
  conversationId: string;
  title?: string;
  lastMessageAt: Date;
  messages: NewMessageInput[];
  quota?: QuotaConsumeInput;
  linkAttachmentIds?: string[];
};

export type CreateAttachmentInput = {
  id: string;
  conversationId: string;
  objectKey: string;
  mime: string;
  sizeBytes: number;
};

export type UpdateAttachmentOcrInput = {
  id: string;
  ocrText: string | null;
  ocrStatus: OcrStatus;
  ocrAttempts?: number;
  ocrErrorCode?: string | null;
  ocrJobId?: string | null;
  ocrStartedAt?: Date | null;
  ocrFinishedAt?: Date | null;
};

export type ProgressConversationRecord = {
  id: string;
  studentId: string;
  subject: string;
  title: string;
  lastMessageAt: Date;
  userMessageCount: number;
  assistantMessageCount: number;
};

export type QuestionEventRecord = {
  studentId: string;
  conversationId: string;
  subject: string;
  createdAt: Date;
};

export const CONVERSATION_REPOSITORY = Symbol('CONVERSATION_REPOSITORY');

export interface ConversationRepository {
  listSummaries(
    studentId: string,
    query?: ListConversationsQuery,
  ): Promise<ListConversationsResult>;
  findByIdForStudent(
    id: string,
    studentId: string,
  ): Promise<ConversationRecord | null>;
  create(input: CreateConversationRecord): Promise<ConversationRecord>;
  appendTurn(input: AppendTurnRecord): Promise<ConversationRecord>;
  createAttachment(
    input: CreateAttachmentInput,
  ): Promise<MessageAttachmentRecord>;
  findAttachmentForStudent(
    id: string,
    studentId: string,
  ): Promise<MessageAttachmentRecord | null>;
  listUnlinkedAttachments(
    conversationId: string,
  ): Promise<MessageAttachmentRecord[]>;
  deleteAttachment(id: string): Promise<void>;
  updateAttachmentOcr(
    input: UpdateAttachmentOcrInput,
  ): Promise<MessageAttachmentRecord>;
  deleteForStudent(id: string, studentId: string): Promise<boolean>;
  updateConversation(
    id: string,
    studentId: string,
    patch: { title?: string; archived?: boolean },
  ): Promise<ConversationRecord | null>;
  listMessagesPage(
    id: string,
    studentId: string,
    options: { before?: Date; limit: number },
  ): Promise<ChatMessageRecord[]>;
  getUsage(userId: string, day: Date): Promise<DailyUsageRecord>;
  listProgressConversations(
    studentId: string,
  ): Promise<ProgressConversationRecord[]>;
  listQuestionEvents(
    studentIds: string[],
    since: Date,
  ): Promise<QuestionEventRecord[]>;
}

export function emptyUsage(
  day: Date,
  limit = FREE_DAILY_QUESTION_LIMIT,
): DailyUsageRecord {
  return { date: dateToDayKey(day), used: 0, limit };
}

export function dailyLimitMessage(limit: number, canUpgrade = false): string {
  if (canUpgrade) {
    return `سهمیه رایگان امروز تمام شد (${limit} سوال). با ارتقا به پلن دانش‌آموز می‌توانید همان روز ادامه دهید.`;
  }
  return `سهمیه امروز تمام شد (${limit} سوال). فردا دوباره تلاش کنید.`;
}

export function assertQuotaAvailable(
  usage: DailyUsageRecord,
  canUpgrade = false,
): void {
  if (usage.used >= usage.limit) {
    throw new AiTutorDomainError(
      'DAILY_LIMIT',
      dailyLimitMessage(usage.limit, canUpgrade),
    );
  }
}
