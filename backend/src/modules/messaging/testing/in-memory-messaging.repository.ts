/* eslint-disable @typescript-eslint/require-await */
import { randomUUID } from 'node:crypto';
import { MAX_DEMO_REPLIES } from '../domain/thread';
import type {
  DemoReplyInput,
  MessagingMessage,
  MessagingRepository,
  MessagingThread,
  NewThreadInput,
} from '../infrastructure/persistence/messaging.repository';

export class InMemoryMessagingRepository implements MessagingRepository {
  private readonly threads = new Map<string, MessagingThread>();

  async findSupportThread(studentId: string, supportUserId: string) {
    return (
      [...this.threads.values()]
        .filter(
          (thread) =>
            thread.createdByUserId === studentId &&
            thread.participants.some(
              (participant) =>
                participant.userId === supportUserId &&
                participant.role === 'support',
            ),
        )
        .sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1))[0] ?? null
    );
  }

  async createThread(input: NewThreadInput) {
    const thread: MessagingThread = {
      id: input.id,
      subject: input.subject,
      createdByUserId: input.studentId,
      lastMessageAt: input.now,
      createdAt: input.now,
      participants: [
        {
          threadId: input.id,
          userId: input.studentId,
          role: 'student',
          lastReadAt: input.now,
        },
        {
          threadId: input.id,
          userId: input.supportUserId,
          role: 'support',
          lastReadAt: null,
        },
      ],
      messages: [
        {
          id: randomUUID(),
          threadId: input.id,
          senderId: input.supportUserId,
          content: input.welcomeContent,
          createdAt: input.now,
        },
      ],
    };
    this.threads.set(thread.id, thread);
    return structuredClone(thread);
  }

  seed(thread: MessagingThread): void {
    this.threads.set(thread.id, structuredClone(thread));
  }

  async findForParticipant(id: string, userId: string) {
    const thread = this.threads.get(id);
    if (!thread || !thread.participants.some((p) => p.userId === userId))
      return null;
    return structuredClone(thread);
  }

  async listForUser(userId: string) {
    return [...this.threads.values()]
      .filter((thread) => thread.participants.some((p) => p.userId === userId))
      .sort((a, b) => (a.lastMessageAt > b.lastMessageAt ? -1 : 1))
      .map((thread) => structuredClone(thread));
  }

  async listMessages(threadId: string, before: Date | null, limit: number) {
    return (this.threads.get(threadId)?.messages ?? [])
      .filter((message) => !before || message.createdAt < before)
      .slice(-limit)
      .map((message) => ({ ...message }));
  }

  async sendMessage(input: {
    id: string;
    threadId: string;
    senderId: string;
    content: string;
    now: Date;
  }) {
    const thread = this.threads.get(input.threadId);
    if (!thread) throw new Error('NOT_FOUND');
    const message: MessagingMessage = {
      id: input.id,
      threadId: input.threadId,
      senderId: input.senderId,
      content: input.content,
      createdAt: input.now,
    };
    thread.messages.push(message);
    thread.lastMessageAt = input.now;
    return { ...message };
  }

  async markRead(threadId: string, userId: string, now: Date) {
    const thread = this.threads.get(threadId);
    const participant = thread?.participants.find(
      (item) => item.userId === userId,
    );
    if (participant) participant.lastReadAt = now;
  }

  async applyDemoReply(input: DemoReplyInput) {
    const thread = this.threads.get(input.threadId);
    if (!thread) return false;
    const last = thread.messages[thread.messages.length - 1];
    if (!last || last.senderId === input.supportUserId) return false;
    if (input.now.getTime() - last.createdAt.getTime() < input.minDelayMs)
      return false;
    const replies = thread.messages.filter(
      (message) =>
        message.senderId === input.supportUserId &&
        message.content === input.content,
    ).length;
    if (replies >= Math.min(input.maxReplies, MAX_DEMO_REPLIES)) return false;
    thread.messages.push({
      id: randomUUID(),
      threadId: input.threadId,
      senderId: input.supportUserId,
      content: input.content,
      createdAt: input.now,
    });
    thread.lastMessageAt = input.now;
    return true;
  }

  async simulateReply(input: {
    id: string;
    threadId: string;
    senderId: string;
    content: string;
    now: Date;
  }) {
    return this.sendMessage(input);
  }
}
