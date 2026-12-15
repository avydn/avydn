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
  messages: { orderBy: { createdAt: 'asc' as const } },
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
    return row ? mapThread(row) : null;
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
    return mapThread(row);
  }

  async findForParticipant(id: string, userId: string) {
    const row = await this.prisma.messageThread.findFirst({
      where: { id, participants: { some: { userId } } },
      include: threadInclude,
    });
    return row ? mapThread(row) : null;
  }

  async listForUser(userId: string) {
    const rows = await this.prisma.messageThread.findMany({
      where: { participants: { some: { userId } } },
      include: threadInclude,
      orderBy: { lastMessageAt: 'desc' },
    });
    return rows.map(mapThread);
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
      const thread = await tx.messageThread.findUnique({
        where: { id: input.threadId },
        include: { messages: { orderBy: { createdAt: 'desc' } } },
      });
      if (!thread) return false;
      const last = thread.messages[0];
      if (!last || last.senderId === input.supportUserId) return false;
      if (input.now.getTime() - last.createdAt.getTime() < input.minDelayMs) {
        return false;
      }
      const replies = thread.messages.filter(
        (message) =>
          message.senderId === input.supportUserId &&
          message.content === input.content,
      ).length;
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
}

function mapMessage(row: {
  id: string;
  threadId: string;
  senderId: string;
  content: string;
  createdAt: Date;
}): MessagingMessage {
  return {
    id: row.id,
    threadId: row.threadId,
    senderId: row.senderId,
    content: row.content,
    createdAt: row.createdAt,
  };
}

function mapThread(row: {
  id: string;
  subject: string;
  createdByUserId: string;
  lastMessageAt: Date;
  createdAt: Date;
  participants: Array<{
    userId: string;
    role: 'student' | 'support' | 'teacher';
    lastReadAt: Date | null;
  }>;
  messages: Array<Parameters<typeof mapMessage>[0]>;
}): MessagingThread {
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
    messages: row.messages.map(mapMessage),
  };
}
