import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma-client/client';
import { PrismaService } from '../../../../prisma/prisma.service';
import { AiTutorDomainError } from '../../domain/ai-tutor.errors';
import { dateToDayKey } from '../../domain/quota-day';
import { previewFromMessages } from '../../domain/welcome-message';
import {
  dailyLimitMessage,
  emptyUsage,
  type AppendTurnRecord,
  type ChatMessageRecord,
  type ConversationRecord,
  type ConversationRepository,
  type CreateAttachmentInput,
  type CreateConversationRecord,
  type DailyUsageRecord,
  type ListConversationsQuery,
  type ListConversationsResult,
  type MessageAttachmentRecord,
  type MessageRole,
  type OcrStatus,
  type ProgressConversationRecord,
  type QuestionEventRecord,
  type QuotaConsumeInput,
  type UpdateAttachmentOcrInput,
} from './conversation.repository';

type AttachmentRow = {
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
};

type MessageRow = {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  metaJson: unknown;
  createdAt: Date;
  attachments?: AttachmentRow[];
};

type ConversationRow = {
  id: string;
  studentId: string;
  subject: string;
  title: string;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  lastMessageAt: Date;
  messages: MessageRow[];
};

const messageInclude = {
  attachments: { orderBy: { createdAt: 'asc' as const } },
};

@Injectable()
export class PrismaConversationRepository implements ConversationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listSummaries(
    studentId: string,
    query: ListConversationsQuery = {},
  ): Promise<ListConversationsResult> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = query.pageSize ?? 20;
    const needle = (query.q ?? '').trim();
    const where: Prisma.ConversationWhereInput = {
      studentId,
      ...(query.archived === undefined
        ? {}
        : query.archived
          ? { archivedAt: { not: null } }
          : { archivedAt: null }),
      ...(needle
        ? {
            OR: [
              { title: { contains: needle, mode: 'insensitive' } },
              {
                messages: {
                  some: {
                    content: { contains: needle, mode: 'insensitive' },
                  },
                },
              },
            ],
          }
        : {}),
    };

    // #121: paginate in the database and select only what the summary needs
    // (latest user message for the preview); the cost no longer grows with
    // the conversation history.
    const [total, rows] = await Promise.all([
      this.prisma.conversation.count({ where }),
      this.prisma.conversation.findMany({
        where,
        // id breaks lastMessageAt ties so page boundaries are stable.
        orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          subject: true,
          title: true,
          archivedAt: true,
          updatedAt: true,
          messages: {
            where: { role: 'user' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              role: true,
              content: true,
              attachments: { select: { id: true }, take: 1 },
            },
          },
        },
      }),
    ]);

    if (rows.length === 0) {
      return { items: [], total, page, pageSize };
    }

    const ids = rows.map((row) => row.id);
    // Welcome-only conversations have no user message; their preview falls
    // back to the latest message, preserving previewFromMessages behavior.
    const withoutUserMessage = rows
      .filter((row) => row.messages.length === 0)
      .map((row) => row.id);
    const fallbackPreviewQuery =
      withoutUserMessage.length === 0
        ? Promise.resolve(
            [] as Array<{ conversationId: string; content: string }>,
          )
        : this.prisma.message.findMany({
            where: { conversationId: { in: withoutUserMessage } },
            orderBy: { createdAt: 'desc' },
            distinct: ['conversationId'],
            select: { conversationId: true, content: true },
          });

    const [counts, fallbackMessages] = await Promise.all([
      this.prisma.message.groupBy({
        by: ['conversationId'],
        where: { conversationId: { in: ids }, role: { not: 'system' } },
        _count: { _all: true },
      }),
      fallbackPreviewQuery,
    ]);

    const countByConversation = new Map(
      counts.map((row) => [row.conversationId, row._count._all]),
    );
    const fallbackPreview = new Map(
      fallbackMessages.map((row) => [row.conversationId, row.content]),
    );

    return {
      items: rows.map((row) => ({
        id: row.id,
        subject: row.subject,
        title: row.title,
        preview:
          row.messages.length > 0
            ? previewFromMessages(row.messages)
            : (fallbackPreview.get(row.id) ?? ''),
        updatedAt: row.updatedAt,
        messageCount: countByConversation.get(row.id) ?? 0,
        archivedAt: row.archivedAt,
      })),
      total,
      page,
      pageSize,
    };
  }

  async findByIdForStudent(
    id: string,
    studentId: string,
  ): Promise<ConversationRecord | null> {
    const row = await this.prisma.conversation.findFirst({
      where: { id, studentId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          include: messageInclude,
        },
      },
    });
    return row ? this.mapConversation(row) : null;
  }

  async create(input: CreateConversationRecord): Promise<ConversationRecord> {
    return this.prisma.$transaction(async (tx) => {
      if (input.quota) {
        await this.consumeQuota(tx, input.quota);
      }

      const row = await tx.conversation.create({
        data: {
          id: input.id,
          studentId: input.studentId,
          subject: input.subject,
          title: input.title,
          lastMessageAt: input.lastMessageAt,
          createdAt: input.createdAt,
          updatedAt: input.lastMessageAt,
          messages: {
            create: input.messages.map((message) => ({
              id: message.id,
              role: message.role,
              content: message.content,
              metaJson: (message.metaJson ?? null) as never,
              createdAt: message.createdAt,
            })),
          },
        },
        include: {
          messages: {
            orderBy: { createdAt: 'asc' },
            include: messageInclude,
          },
        },
      });

      return this.mapConversation(row);
    });
  }

  async appendTurn(input: AppendTurnRecord): Promise<ConversationRecord> {
    return this.prisma.$transaction(async (tx) => {
      if (input.quota) {
        await this.consumeQuota(tx, input.quota);
      }

      await tx.message.createMany({
        data: input.messages.map((message) => ({
          id: message.id,
          conversationId: input.conversationId,
          role: message.role,
          content: message.content,
          metaJson: (message.metaJson ?? null) as never,
          createdAt: message.createdAt,
        })),
      });

      const userMessage = input.messages.find((item) => item.role === 'user');
      if (userMessage && input.linkAttachmentIds?.length) {
        await tx.messageAttachment.updateMany({
          where: {
            id: { in: input.linkAttachmentIds },
            conversationId: input.conversationId,
            messageId: null,
          },
          data: { messageId: userMessage.id },
        });
      }

      const row = await tx.conversation.update({
        where: { id: input.conversationId },
        data: {
          title: input.title,
          lastMessageAt: input.lastMessageAt,
          updatedAt: input.lastMessageAt,
        },
        include: {
          messages: {
            orderBy: { createdAt: 'asc' },
            include: messageInclude,
          },
        },
      });

      return this.mapConversation(row);
    });
  }

  async createAttachment(
    input: CreateAttachmentInput,
  ): Promise<MessageAttachmentRecord> {
    const row = await this.prisma.messageAttachment.create({
      data: {
        id: input.id,
        conversationId: input.conversationId,
        objectKey: input.objectKey,
        mime: input.mime,
        sizeBytes: input.sizeBytes,
        ocrStatus: 'pending',
      },
    });
    return this.mapAttachment(row);
  }

  async findAttachmentForStudent(
    id: string,
    studentId: string,
  ): Promise<MessageAttachmentRecord | null> {
    const row = await this.prisma.messageAttachment.findFirst({
      where: {
        id,
        conversation: { studentId },
      },
    });
    return row ? this.mapAttachment(row) : null;
  }

  async listUnlinkedAttachments(
    conversationId: string,
  ): Promise<MessageAttachmentRecord[]> {
    const rows = await this.prisma.messageAttachment.findMany({
      where: { conversationId, messageId: null },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => this.mapAttachment(row));
  }

  async deleteAttachment(id: string): Promise<void> {
    await this.prisma.messageAttachment.deleteMany({ where: { id } });
  }

  async updateAttachmentOcr(
    input: UpdateAttachmentOcrInput,
  ): Promise<MessageAttachmentRecord> {
    const row = await this.prisma.messageAttachment.update({
      where: { id: input.id },
      data: {
        ocrText: input.ocrText,
        ocrStatus: input.ocrStatus,
        ...(input.ocrAttempts !== undefined
          ? { ocrAttempts: input.ocrAttempts }
          : {}),
        ...(input.ocrErrorCode !== undefined
          ? { ocrErrorCode: input.ocrErrorCode }
          : {}),
        ...(input.ocrJobId !== undefined ? { ocrJobId: input.ocrJobId } : {}),
        ...(input.ocrStartedAt !== undefined
          ? { ocrStartedAt: input.ocrStartedAt }
          : {}),
        ...(input.ocrFinishedAt !== undefined
          ? { ocrFinishedAt: input.ocrFinishedAt }
          : {}),
      },
    });
    return this.mapAttachment(row);
  }

  async deleteForStudent(id: string, studentId: string): Promise<boolean> {
    const result = await this.prisma.conversation.deleteMany({
      where: { id, studentId },
    });
    return result.count > 0;
  }

  async listProgressConversations(
    studentId: string,
  ): Promise<ProgressConversationRecord[]> {
    const rows = await this.prisma.conversation.findMany({
      where: { studentId },
      orderBy: { lastMessageAt: 'desc' },
      include: {
        messages: { select: { role: true } },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      studentId: row.studentId,
      subject: row.subject,
      title: row.title,
      lastMessageAt: row.lastMessageAt,
      userMessageCount: row.messages.filter((item) => item.role === 'user')
        .length,
      assistantMessageCount: row.messages.filter(
        (item) => item.role === 'assistant',
      ).length,
    }));
  }

  async listQuestionEvents(
    studentIds: string[],
    since: Date,
  ): Promise<QuestionEventRecord[]> {
    if (studentIds.length === 0) return [];

    const rows = await this.prisma.message.findMany({
      where: {
        role: 'user',
        createdAt: { gte: since },
        conversation: { studentId: { in: studentIds } },
      },
      select: {
        createdAt: true,
        conversationId: true,
        conversation: { select: { studentId: true, subject: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return rows.map((row) => ({
      studentId: row.conversation.studentId,
      conversationId: row.conversationId,
      subject: row.conversation.subject,
      createdAt: row.createdAt,
    }));
  }

  async getUsage(userId: string, day: Date): Promise<DailyUsageRecord> {
    const row = await this.prisma.usageQuota.findUnique({
      where: { userId_day: { userId, day } },
    });
    if (!row) return emptyUsage(day);
    return {
      date: dateToDayKey(row.day),
      used: row.aiQuestionsUsed,
      limit: row.aiQuestionsLimit,
    };
  }

  // Atomic guard (#20): the check and increment happen in one statement
  // under the row lock, so parallel requests can never push usage past the
  // limit. No RETURNING row means the cap was already reached.
  private async consumeQuota(
    tx: Prisma.TransactionClient,
    quota: QuotaConsumeInput,
  ): Promise<void> {
    const limit = quota.limit;
    if (limit < 1) {
      throw new AiTutorDomainError(
        'DAILY_LIMIT',
        dailyLimitMessage(limit, quota.canUpgrade),
      );
    }

    const rows = await tx.$queryRaw<Array<{ ai_questions_used: number }>>`
      INSERT INTO "usage_quotas"
        ("user_id", "day", "ai_questions_used", "ai_questions_limit", "updated_at")
      VALUES
        (CAST(${quota.userId} AS UUID), CAST(${dateToDayKey(quota.day)} AS DATE), 1, ${limit}, now())
      ON CONFLICT ("user_id", "day") DO UPDATE
        SET "ai_questions_used" = "usage_quotas"."ai_questions_used" + 1,
            "ai_questions_limit" = EXCLUDED."ai_questions_limit",
            "updated_at" = now()
      WHERE "usage_quotas"."ai_questions_used" < EXCLUDED."ai_questions_limit"
      RETURNING "ai_questions_used"
    `;
    if (rows.length === 0) {
      throw new AiTutorDomainError(
        'DAILY_LIMIT',
        dailyLimitMessage(limit, quota.canUpgrade),
      );
    }
  }

  async updateConversation(
    id: string,
    studentId: string,
    patch: { title?: string; archived?: boolean },
  ): Promise<ConversationRecord | null> {
    const found = await this.prisma.conversation.findFirst({
      where: { id, studentId },
      select: { id: true },
    });
    if (!found) return null;
    const row = await this.prisma.conversation.update({
      where: { id },
      data: {
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.archived !== undefined
          ? { archivedAt: patch.archived ? new Date() : null }
          : {}),
      },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          include: messageInclude,
        },
      },
    });
    return this.mapConversation(row);
  }

  async listMessagesPage(
    id: string,
    studentId: string,
    options: { before?: Date; limit: number },
  ): Promise<ChatMessageRecord[]> {
    const rows = await this.prisma.message.findMany({
      where: {
        conversationId: id,
        conversation: { studentId },
        ...(options.before ? { createdAt: { lt: options.before } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: options.limit,
      include: messageInclude,
    });
    return rows
      .map((row) => this.mapMessage(row))
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  private mapConversation(row: ConversationRow): ConversationRecord {
    return {
      id: row.id,
      studentId: row.studentId,
      subject: row.subject,
      title: row.title,
      archivedAt: row.archivedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      lastMessageAt: row.lastMessageAt,
      messages: row.messages.map((message) => this.mapMessage(message)),
    };
  }

  private mapMessage(row: MessageRow): ChatMessageRecord {
    return {
      id: row.id,
      conversationId: row.conversationId,
      role: row.role,
      content: row.content,
      metaJson: row.metaJson ?? null,
      createdAt: row.createdAt,
      attachments: (row.attachments ?? []).map((item) =>
        this.mapAttachment(item),
      ),
    };
  }

  private mapAttachment(row: AttachmentRow): MessageAttachmentRecord {
    return {
      id: row.id,
      conversationId: row.conversationId,
      messageId: row.messageId,
      objectKey: row.objectKey,
      mime: row.mime,
      sizeBytes: row.sizeBytes,
      ocrText: row.ocrText,
      ocrStatus: row.ocrStatus,
      ocrAttempts: row.ocrAttempts,
      ocrErrorCode: row.ocrErrorCode,
      ocrJobId: row.ocrJobId,
      ocrStartedAt: row.ocrStartedAt,
      ocrFinishedAt: row.ocrFinishedAt,
      createdAt: row.createdAt,
    };
  }
}
