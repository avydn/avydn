/* eslint-disable @typescript-eslint/require-await */
import { AiTutorDomainError } from '../domain/ai-tutor.errors';
import { dateToDayKey } from '../domain/quota-day';
import { previewFromMessages } from '../domain/welcome-message';
import {
  dailyLimitMessage,
  emptyUsage,
  type AppendTurnRecord,
  type ConversationRecord,
  type ConversationRepository,
  type CreateAttachmentInput,
  type CreateConversationRecord,
  type DailyUsageRecord,
  type ListConversationsQuery,
  type ListConversationsResult,
  type MessageAttachmentRecord,
  type ProgressConversationRecord,
  type QuestionEventRecord,
  type QuotaConsumeInput,
  type UpdateAttachmentOcrInput,
} from '../infrastructure/persistence/conversation.repository';

function cloneAttachment(
  row: MessageAttachmentRecord,
): MessageAttachmentRecord {
  return { ...row };
}

function cloneConversation(row: ConversationRecord): ConversationRecord {
  return {
    ...row,
    messages: row.messages.map((message) => ({
      ...message,
      attachments: (message.attachments ?? []).map(cloneAttachment),
    })),
  };
}

/** In-memory ConversationRepository for unit tests. */
export class InMemoryConversationRepository implements ConversationRepository {
  conversations = new Map<string, ConversationRecord>();
  usage = new Map<string, DailyUsageRecord>();
  attachments = new Map<string, MessageAttachmentRecord>();

  seed(conversation: ConversationRecord): void {
    const cloned = cloneConversation({
      ...conversation,
      messages: conversation.messages.map((message) => ({
        ...message,
        attachments: message.attachments ?? [],
      })),
    });
    this.conversations.set(cloned.id, cloned);
    for (const message of cloned.messages) {
      for (const attachment of message.attachments) {
        this.attachments.set(attachment.id, cloneAttachment(attachment));
      }
    }
  }

  seedUsage(userId: string, usage: DailyUsageRecord): void {
    this.usage.set(this.usageKey(userId, usage.date), { ...usage });
  }

  async listSummaries(
    studentId: string,
    query: ListConversationsQuery = {},
  ): Promise<ListConversationsResult> {
    const needle = (query.q ?? '').trim().toLocaleLowerCase('fa');
    const page = Math.max(1, query.page ?? 1);
    const pageSize = query.pageSize ?? 20;
    const items = [...this.conversations.values()]
      .filter((item) => item.studentId === studentId)
      .filter((item) =>
        query.archived === undefined
          ? true
          : query.archived
            ? item.archivedAt != null
            : item.archivedAt == null,
      )
      // #121: parity with the Prisma search, which matches any message
      // content, not only the latest preview.
      .filter(
        (item) =>
          !needle ||
          item.title.toLocaleLowerCase('fa').includes(needle) ||
          item.messages.some((message) =>
            message.content.toLocaleLowerCase('fa').includes(needle),
          ),
      )
      .sort(
        (a, b) =>
          b.lastMessageAt.getTime() - a.lastMessageAt.getTime() ||
          b.id.localeCompare(a.id),
      )
      .map((item) => ({
        id: item.id,
        subject: item.subject,
        title: item.title,
        preview: previewFromMessages(item.messages),
        updatedAt: item.updatedAt,
        messageCount: item.messages.filter(
          (message) => message.role !== 'system',
        ).length,
        archivedAt: item.archivedAt ?? null,
      }));
    return {
      items: items.slice((page - 1) * pageSize, page * pageSize),
      total: items.length,
      page,
      pageSize,
    };
  }

  async findByIdForStudent(
    id: string,
    studentId: string,
  ): Promise<ConversationRecord | null> {
    const row = this.conversations.get(id);
    if (!row || row.studentId !== studentId) return null;
    return this.hydrate(cloneConversation(row));
  }

  async create(input: CreateConversationRecord): Promise<ConversationRecord> {
    if (input.quota) {
      this.consumeQuota(input.quota);
    }
    const record: ConversationRecord = {
      id: input.id,
      studentId: input.studentId,
      subject: input.subject,
      title: input.title,
      archivedAt: null,
      createdAt: input.createdAt,
      updatedAt: input.lastMessageAt,
      lastMessageAt: input.lastMessageAt,
      messages: input.messages.map((message) => ({
        id: message.id,
        conversationId: input.id,
        role: message.role,
        content: message.content,
        metaJson: message.metaJson ?? null,
        createdAt: message.createdAt,
        attachments: [],
      })),
    };
    this.conversations.set(record.id, record);
    return this.hydrate(cloneConversation(record));
  }

  async appendTurn(input: AppendTurnRecord): Promise<ConversationRecord> {
    const existing = this.conversations.get(input.conversationId);
    if (!existing) {
      throw new AiTutorDomainError('NOT_FOUND', 'گفتگو پیدا نشد.');
    }
    if (input.quota) {
      this.consumeQuota(input.quota);
    }
    existing.title = input.title ?? existing.title;
    existing.lastMessageAt = input.lastMessageAt;
    existing.updatedAt = input.lastMessageAt;
    existing.messages.push(
      ...input.messages.map((message) => ({
        id: message.id,
        conversationId: existing.id,
        role: message.role,
        content: message.content,
        metaJson: message.metaJson ?? null,
        createdAt: message.createdAt,
        attachments: [],
      })),
    );

    const userMessage = input.messages.find((item) => item.role === 'user');
    if (userMessage && input.linkAttachmentIds?.length) {
      for (const id of input.linkAttachmentIds) {
        const attachment = this.attachments.get(id);
        if (
          attachment &&
          attachment.conversationId === existing.id &&
          attachment.messageId === null
        ) {
          attachment.messageId = userMessage.id;
        }
      }
    }
    return this.hydrate(cloneConversation(existing));
  }

  async createAttachment(
    input: CreateAttachmentInput,
  ): Promise<MessageAttachmentRecord> {
    const record: MessageAttachmentRecord = {
      id: input.id,
      conversationId: input.conversationId,
      messageId: null,
      objectKey: input.objectKey,
      mime: input.mime,
      sizeBytes: input.sizeBytes,
      ocrText: null,
      ocrStatus: 'pending',
      ocrAttempts: 0,
      ocrErrorCode: null,
      ocrJobId: null,
      ocrStartedAt: null,
      ocrFinishedAt: null,
      createdAt: new Date(),
    };
    this.attachments.set(record.id, record);
    return cloneAttachment(record);
  }

  async findAttachmentForStudent(
    id: string,
    studentId: string,
  ): Promise<MessageAttachmentRecord | null> {
    const row = this.attachments.get(id);
    if (!row) return null;
    const conversation = this.conversations.get(row.conversationId);
    if (!conversation || conversation.studentId !== studentId) return null;
    return cloneAttachment(row);
  }

  async listUnlinkedAttachments(
    conversationId: string,
  ): Promise<MessageAttachmentRecord[]> {
    return [...this.attachments.values()]
      .filter(
        (item) =>
          item.conversationId === conversationId && item.messageId === null,
      )
      .map(cloneAttachment);
  }

  async deleteAttachment(id: string): Promise<void> {
    this.attachments.delete(id);
  }

  async updateAttachmentOcr(
    input: UpdateAttachmentOcrInput,
  ): Promise<MessageAttachmentRecord> {
    const row = this.attachments.get(input.id);
    if (!row) {
      throw new AiTutorDomainError('NOT_FOUND', 'پیوست پیدا نشد.');
    }
    row.ocrText = input.ocrText;
    row.ocrStatus = input.ocrStatus;
    if (input.ocrAttempts !== undefined) row.ocrAttempts = input.ocrAttempts;
    if (input.ocrErrorCode !== undefined) row.ocrErrorCode = input.ocrErrorCode;
    if (input.ocrJobId !== undefined) row.ocrJobId = input.ocrJobId;
    if (input.ocrStartedAt !== undefined) row.ocrStartedAt = input.ocrStartedAt;
    if (input.ocrFinishedAt !== undefined)
      row.ocrFinishedAt = input.ocrFinishedAt;
    return cloneAttachment(row);
  }

  async deleteForStudent(id: string, studentId: string): Promise<boolean> {
    const row = this.conversations.get(id);
    if (!row || row.studentId !== studentId) return false;
    this.conversations.delete(id);
    for (const [attachmentId, attachment] of this.attachments) {
      if (attachment.conversationId === id) {
        this.attachments.delete(attachmentId);
      }
    }
    return true;
  }

  async updateConversation(
    id: string,
    studentId: string,
    patch: { title?: string; archived?: boolean },
  ) {
    const row = this.conversations.get(id);
    if (!row || row.studentId !== studentId) return null;
    if (patch.title !== undefined) row.title = patch.title;
    if (patch.archived !== undefined) {
      row.archivedAt = patch.archived ? new Date() : null;
    }
    return this.hydrate(cloneConversation(row));
  }

  async listMessagesPage(
    id: string,
    studentId: string,
    options: { before?: Date; limit: number },
  ) {
    const row = this.conversations.get(id);
    if (!row || row.studentId !== studentId) return [];
    return row.messages
      .filter(
        (message) => !options.before || message.createdAt < options.before,
      )
      .slice(-options.limit)
      .map((message) => ({ ...message }));
  }

  async listProgressConversations(
    studentId: string,
  ): Promise<ProgressConversationRecord[]> {
    return [...this.conversations.values()]
      .filter((item) => item.studentId === studentId)
      .sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime())
      .map((item) => ({
        id: item.id,
        studentId: item.studentId,
        subject: item.subject,
        title: item.title,
        lastMessageAt: item.lastMessageAt,
        userMessageCount: item.messages.filter(
          (message) => message.role === 'user',
        ).length,
        assistantMessageCount: item.messages.filter(
          (message) => message.role === 'assistant',
        ).length,
      }));
  }

  async listQuestionEvents(
    studentIds: string[],
    since: Date,
  ): Promise<QuestionEventRecord[]> {
    const allowed = new Set(studentIds);
    const events: QuestionEventRecord[] = [];
    for (const conversation of this.conversations.values()) {
      if (!allowed.has(conversation.studentId)) continue;
      for (const message of conversation.messages) {
        if (message.role !== 'user' || message.createdAt < since) continue;
        events.push({
          studentId: conversation.studentId,
          conversationId: conversation.id,
          subject: conversation.subject,
          createdAt: message.createdAt,
        });
      }
    }
    return events.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async getUsage(userId: string, day: Date): Promise<DailyUsageRecord> {
    const current = this.usage.get(this.usageKey(userId, dateToDayKey(day)));
    return current ? { ...current } : emptyUsage(day);
  }

  private hydrate(row: ConversationRecord): ConversationRecord {
    const byMessage = new Map<string, MessageAttachmentRecord[]>();
    for (const attachment of this.attachments.values()) {
      if (attachment.conversationId !== row.id || !attachment.messageId) {
        continue;
      }
      const list = byMessage.get(attachment.messageId) ?? [];
      list.push(cloneAttachment(attachment));
      byMessage.set(attachment.messageId, list);
    }
    return {
      ...row,
      messages: row.messages.map((message) => ({
        ...message,
        attachments: byMessage.get(message.id) ?? [],
      })),
    };
  }

  // Synchronous check-and-set with no await in between, so concurrent
  // callers cannot interleave (#20); mirrors the Prisma atomic upsert.
  private consumeQuota(quota: QuotaConsumeInput): void {
    const date = dateToDayKey(quota.day);
    const key = this.usageKey(quota.userId, date);
    const current = this.usage.get(key) ?? {
      date,
      used: 0,
      limit: quota.limit,
    };
    current.limit = quota.limit;
    if (current.used >= current.limit) {
      throw new AiTutorDomainError(
        'DAILY_LIMIT',
        dailyLimitMessage(current.limit, quota.canUpgrade),
      );
    }
    this.usage.set(key, { ...current, used: current.used + 1 });
  }

  private usageKey(userId: string, date: string): string {
    return `${userId}:${date}`;
  }
}
