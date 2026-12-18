import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import type {
  DemoReplyInput,
  MessagingMessage,
  MessagingRepository,
  MessagingThread,
  NewThreadInput,
} from './messaging.repository';

const threadInclude = {
  participants: { orderBy: { joinedAt: 'asc' as const } },
  // #122: summaries only need the latest message; the full history is served
  // by the paginated listMessages query.
  messages: { orderBy: { createdAt: 'desc' as const }, take: 1 },
};

type ThreadParticipantRow = {
  userId: string;
  role: 'student' | 'support' | 'teacher';
  lastReadAt: Date | null;
};

type MessageRow = {
  id: string;
  threadId: string;
  senderId: string;
  content: string;
  createdAt: Date;
};

type ThreadRow = {
  id: string;
  subject: string;
  createdByUserId: string;
  lastMessageAt: Date;
  createdAt: Date;
  participants: ThreadParticipantRow[];
  messages: MessageRow[];
};

@Injectable()
export class PrismaMessagingRepository implements MessagingRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findSupportThread(studentId: string, supportUserId: string) {
    const row = await this.prisma.messageThread.findFirst({
      where: {
        createdByUserId: studentId,
        participants: { some: { userId: supportUserId, role: 'support' } },
      },
      include: threadInclude,
      orderBy: { createdAt: 'desc' },
    });
    return row ? this.toSummary(row, studentId) : null;
  }

  async createThread(input: NewThreadInput) {
    const row = await this.prisma.messageThread.create({
      data: {
        id: input.id,
        subject: input.subject,
        createdByUserId: input.studentId,
        lastMessageAt: input.now,
        participants: {
          create: [
            { userId: input.studentId, role: 'student' },
            { userId: input.supportUserId, role: 'support' },
          ],
        },
        messages: {
          create: {
            id: randomUUID(),
            senderId: input.supportUserId,
            content: input.welcomeContent,
            createdAt: input.now,
          },
        },
      },
      include: threadInclude,
    });
    return this.toSummary(row, input.studentId);
  }

  async findForParticipant(id: string, userId: string) {
    const row = await this.prisma.messageThread.findFirst({
      where: { id, participants: { some: { userId } } },
      include: threadInclude,
    });
    return row ? this.toSummary(row, userId) : null;
  }

  async listForUser(userId: string) {
    const rows = await this.prisma.messageThread.findMany({
      where: { participants: { some: { userId } } },
      include: threadInclude,
      orderBy: { lastMessageAt: 'desc' },
    });
    if (rows.length === 0) return [];
    const unread = await this.unreadCounts(
      rows.map((row) => ({
        id: row.id,
        lastReadAt: participantLastReadAt(row.participants, userId),
      })),
      userId,
    );
    return rows.map((row) => mapThread(row, unread.get(row.id) ?? 0));
  }

  async listMessages(threadId: string, before: Date | null, limit: number) {
    const rows = await this.prisma.directMessage.findMany({
      where: {
        threadId,
        ...(before ? { createdAt: { lt: before } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows
      .map(mapMessage)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async sendMessage(input: {
    id: string;
    threadId: string;
    senderId: string;
    content: string;
    now: Date;
  }) {
    const [message] = await this.prisma.$transaction([
      this.prisma.directMessage.create({
        data: {
          id: input.id,
          threadId: input.threadId,
          senderId: input.senderId,
          content: input.content,
          createdAt: input.now,
        },
      }),
      this.prisma.messageThread.update({
        where: { id: input.threadId },
        data: { lastMessageAt: input.now },
      }),
    ]);
    return mapMessage(message);
  }

  async markRead(threadId: string, userId: string, now: Date) {
    await this.prisma.threadParticipant.update({
      where: { threadId_userId: { threadId, userId } },
      data: { lastReadAt: now },
    });
  }

  async applyDemoReply(input: DemoReplyInput) {
    return this.prisma.$transaction(async (tx) => {
      // #122: bounded reads only - the latest message and a matching count.
      const last = await tx.directMessage.findFirst({
        where: { threadId: input.threadId },
        orderBy: { createdAt: 'desc' },
        select: { senderId: true, createdAt: true },
      });
      if (!last || last.senderId === input.supportUserId) return false;
      if (input.now.getTime() - last.createdAt.getTime() < input.minDelayMs) {
        return false;
      }
      const replies = await tx.directMessage.count({
        where: {
          threadId: input.threadId,
          senderId: input.supportUserId,
          content: input.content,
        },
      });
      if (replies >= input.maxReplies) return false;
      await tx.directMessage.create({
        data: {
          id: randomUUID(),
          threadId: input.threadId,
          senderId: input.supportUserId,
          content: input.content,
          createdAt: input.now,
        },
      });
      await tx.messageThread.update({
        where: { id: input.threadId },
        data: { lastMessageAt: input.now },
      });
      return true;
    });
  }

  async simulateReply(input: {
    id: string;
    threadId: string;
    senderId: string;
    content: string;
    now: Date;
  }) {
    const [message] = await this.prisma.$transaction([
      this.prisma.directMessage.create({
        data: {
          id: input.id,
          threadId: input.threadId,
          senderId: input.senderId,
          content: input.content,
          createdAt: input.now,
        },
      }),
      this.prisma.messageThread.update({
        where: { id: input.threadId },
        data: { lastMessageAt: input.now },
      }),
    ]);
    return mapMessage(message);
  }

  private async toSummary(
    row: ThreadRow,
    userId: string,
  ): Promise<MessagingThread> {
    const unread = await this.unreadCounts(
      [
        {
          id: row.id,
          lastReadAt: participantLastReadAt(row.participants, userId),
        },
      ],
      userId,
    );
    return mapThread(row, unread.get(row.id) ?? 0);
  }

  /**
   * One grouped query for every thread in the request. The per-thread
   * lastReadAt cutoff is expressed as an OR so the (threadId, createdAt)
   * index still applies and cost does not grow with message history.
   */
  private async unreadCounts(
    threads: Array<{ id: string; lastReadAt: Date | null }>,
    userId: string,
  ): Promise<Map<string, number>> {
    if (threads.length === 0) return new Map();
    const rows = await this.prisma.directMessage.groupBy({
      by: ['threadId'],
      where: {
        threadId: { in: threads.map((thread) => thread.id) },
        senderId: { not: userId },
        OR: threads.map((thread) =>
          thread.lastReadAt
            ? { threadId: thread.id, createdAt: { gt: thread.lastReadAt } }
            : { threadId: thread.id },
        ),
      },
      _count: { _all: true },
    });
    return new Map(rows.map((row) => [row.threadId, row._count._all] as const));
  }
}

function participantLastReadAt(
  participants: ThreadParticipantRow[],
  userId: string,
): Date | null {
  return (
    participants.find((item) => item.userId === userId)?.lastReadAt ?? null
  );
}

function mapMessage(row: MessageRow): MessagingMessage {
  return {
    id: row.id,
    threadId: row.threadId,
    senderId: row.senderId,
    content: row.content,
    createdAt: row.createdAt,
  };
}

function mapThread(row: ThreadRow, unreadCount: number): MessagingThread {
  return {
    id: row.id,
    subject: row.subject,
    createdByUserId: row.createdByUserId,
    lastMessageAt: row.lastMessageAt,
    createdAt: row.createdAt,
    participants: row.participants.map((participant) => ({
      userId: participant.userId,
      role: participant.role,
      lastReadAt: participant.lastReadAt,
      threadId: row.id,
    })),
    lastMessage: row.messages[0] ? mapMessage(row.messages[0]) : null,
    unreadCount,
  };
}
