import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { assertMessageContent, previewFromContent } from '../domain/message';
import { MessagingDomainError } from '../domain/messaging.errors';
import {
  assertParticipant,
  unreadCount,
  type ParticipantRecord,
  type ThreadRecord,
} from '../domain/thread';
import { SupportAccountResolver } from '../infrastructure/support-account';
import {
  MESSAGING_REPOSITORY,
  type MessagingRepository,
  type MessagingThread,
} from '../infrastructure/persistence/messaging.repository';
import { DemoAutoresponder } from './demo-autoresponder';

const WELCOME_MESSAGE =
  'سلام! من پشتیبانی دموی Novis هستم. سوال خود را درباره مطالعه یا آزمونها بپرسید تا راهنمایی کنم.';

function toThreadRecord(thread: MessagingThread): ThreadRecord {
  return {
    id: thread.id,
    subject: thread.subject,
    createdByUserId: thread.createdByUserId,
    lastMessageAt: thread.lastMessageAt,
    createdAt: thread.createdAt,
    participants: thread.participants,
    messages: thread.messages,
  };
}

async function participantView(
  thread: MessagingThread,
  profiles: ProfileFacade,
): Promise<ParticipantRecord[]> {
  return Promise.all(
    thread.participants.map(async (participant) => ({
      ...participant,
      displayName: await profiles.displayName(participant.userId),
    })),
  );
}

async function ownedThread(
  repository: MessagingRepository,
  id: string,
  userId: string,
): Promise<MessagingThread> {
  const thread = await repository.findForParticipant(id, userId);
  if (!thread) {
    throw new MessagingDomainError('NOT_FOUND', 'گفتگو پیدا نشد.');
  }
  assertParticipant(toThreadRecord(thread), userId);
  return thread;
}

@Injectable()
export class GetOrCreateSupportThreadUseCase {
  constructor(
    @Inject(MESSAGING_REPOSITORY)
    private readonly repository: MessagingRepository,
    private readonly support: SupportAccountResolver,
  ) {}

  async execute(authUser: AuthUser, subject?: string) {
    if (authUser.role !== 'student') {
      throw new MessagingDomainError(
        'FORBIDDEN',
        'این گفتگو فقط برای دانشآموزان است.',
      );
    }
    const supportUserId = await this.support.resolve();
    const existing = await this.repository.findSupportThread(
      authUser.id,
      supportUserId,
    );
    if (existing) return { thread: existing, created: false };
    const thread = await this.repository.createThread({
      id: randomUUID(),
      subject: subject?.trim().slice(0, 120) || 'پشتیبانی Novis (دمو)',
      studentId: authUser.id,
      supportUserId,
      welcomeContent: WELCOME_MESSAGE,
      now: new Date(),
    });
    return { thread, created: true };
  }
}

@Injectable()
export class ListThreadsUseCase {
  constructor(
    @Inject(MESSAGING_REPOSITORY)
    private readonly repository: MessagingRepository,
    private readonly profiles: ProfileFacade,
    private readonly autoresponder: DemoAutoresponder,
    private readonly support: SupportAccountResolver,
  ) {}

  async execute(authUser: AuthUser) {
    const supportId = await this.support.resolve().catch(() => null);
    const threads = await this.repository.listForUser(authUser.id);
    for (const thread of threads) {
      if (supportId) await this.autoresponder.maybeReply(thread.id, supportId);
    }
    const fresh = supportId
      ? await this.repository.listForUser(authUser.id)
      : threads;
    return Promise.all(
      fresh.map(async (thread) => {
        const record = toThreadRecord(thread);
        const last = thread.messages[thread.messages.length - 1];
        return {
          id: thread.id,
          subject: thread.subject,
          lastMessageAt: thread.lastMessageAt.toISOString(),
          unreadCount: unreadCount(record, authUser.id),
          preview: previewFromContent(last?.content ?? ''),
          participants: await participantView(thread, this.profiles),
        };
      }),
    );
  }
}

@Injectable()
export class ListMessagesUseCase {
  constructor(
    @Inject(MESSAGING_REPOSITORY)
    private readonly repository: MessagingRepository,
    private readonly autoresponder: DemoAutoresponder,
    private readonly support: SupportAccountResolver,
  ) {}

  async execute(
    authUser: AuthUser,
    threadId: string,
    before: Date | null,
    limit: number,
  ) {
    await ownedThread(this.repository, threadId, authUser.id);
    const supportId = await this.support.resolve().catch(() => null);
    if (supportId) await this.autoresponder.maybeReply(threadId, supportId);
    const messages = await this.repository.listMessages(
      threadId,
      before,
      limit,
    );
    return messages.map((message) => ({
      id: message.id,
      senderId: message.senderId,
      content: message.content,
      createdAt: message.createdAt.toISOString(),
    }));
  }
}

@Injectable()
export class SendMessageUseCase {
  constructor(
    @Inject(MESSAGING_REPOSITORY)
    private readonly repository: MessagingRepository,
  ) {}

  async execute(authUser: AuthUser, threadId: string, content: string) {
    await ownedThread(this.repository, threadId, authUser.id);
    let valid: string;
    try {
      valid = assertMessageContent(content);
    } catch (error) {
      throw new MessagingDomainError(
        'VALIDATION',
        error instanceof Error ? error.message : 'پیام نامعتبر است.',
      );
    }
    const message = await this.repository.sendMessage({
      id: randomUUID(),
      threadId,
      senderId: authUser.id,
      content: valid,
      now: new Date(),
    });
    return {
      id: message.id,
      senderId: message.senderId,
      content: message.content,
      createdAt: message.createdAt.toISOString(),
    };
  }
}

@Injectable()
export class MarkReadUseCase {
  constructor(
    @Inject(MESSAGING_REPOSITORY)
    private readonly repository: MessagingRepository,
  ) {}

  async execute(authUser: AuthUser, threadId: string) {
    await ownedThread(this.repository, threadId, authUser.id);
    await this.repository.markRead(threadId, authUser.id, new Date());
    return { unreadCount: 0 };
  }
}

@Injectable()
export class SimulateReplyUseCase {
  constructor(
    @Inject(MESSAGING_REPOSITORY)
    private readonly repository: MessagingRepository,
    private readonly support: SupportAccountResolver,
  ) {}

  async execute(authUser: AuthUser, threadId: string, content?: string) {
    if (this.isProduction()) {
      throw new MessagingDomainError('NOT_FOUND', 'گفتگو پیدا نشد.');
    }
    await ownedThread(this.repository, threadId, authUser.id);
    const supportId = await this.support.resolve();
    let valid: string;
    try {
      valid = assertMessageContent(content ?? WELCOME_MESSAGE);
    } catch {
      valid = WELCOME_MESSAGE;
    }
    const message = await this.repository.simulateReply({
      id: randomUUID(),
      threadId,
      senderId: supportId,
      content: valid,
      now: new Date(),
    });
    return {
      id: message.id,
      senderId: message.senderId,
      content: message.content,
      createdAt: message.createdAt.toISOString(),
    };
  }

  private isProduction(): boolean {
    return process.env.NODE_ENV === 'production';
  }
}

@Injectable()
export class MessagingUnreadUseCase {
  constructor(
    @Inject(MESSAGING_REPOSITORY)
    private readonly repository: MessagingRepository,
  ) {}

  async execute(studentId: string): Promise<number> {
    const threads = await this.repository.listForUser(studentId);
    return threads.reduce(
      (sum, thread) => sum + unreadCount(toThreadRecord(thread), studentId),
      0,
    );
  }
}
