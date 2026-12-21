import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import {
  GetOrCreateSupportThreadUseCase,
  ListMessagesUseCase,
  ListThreadsUseCase,
  MarkReadUseCase,
  MessagingUnreadUseCase,
  SendMessageUseCase,
  SimulateReplyUseCase,
  type ThreadSummaryView,
} from './messaging.use-cases';

@Injectable()
export class MessagingFacade {
  constructor(
    private readonly getOrCreate: GetOrCreateSupportThreadUseCase,
    private readonly listThreadsUseCase: ListThreadsUseCase,
    private readonly listMessagesUseCase: ListMessagesUseCase,
    private readonly sendMessageUseCase: SendMessageUseCase,
    private readonly markReadUseCase: MarkReadUseCase,
    private readonly simulateReplyUseCase: SimulateReplyUseCase,
    private readonly unread: MessagingUnreadUseCase,
  ) {}

  async openSupportThread(
    authUser: AuthUser,
    subject?: string,
  ): Promise<{ thread: ThreadSummaryView; created: boolean }> {
    const { thread, created } = await this.getOrCreate.execute(
      authUser,
      subject,
    );
    return { thread: await this.listThreadsUseCase.toSummary(thread), created };
  }

  listThreads(authUser: AuthUser) {
    return this.listThreadsUseCase.execute(authUser);
  }

  listMessages(
    authUser: AuthUser,
    threadId: string,
    before: Date | null,
    limit: number,
  ) {
    return this.listMessagesUseCase.execute(authUser, threadId, before, limit);
  }

  send(authUser: AuthUser, threadId: string, content: string) {
    return this.sendMessageUseCase.execute(authUser, threadId, content);
  }

  markRead(authUser: AuthUser, threadId: string) {
    return this.markReadUseCase.execute(authUser, threadId);
  }

  simulateReply(authUser: AuthUser, threadId: string, content?: string) {
    return this.simulateReplyUseCase.execute(authUser, threadId, content);
  }

  unreadForStudent(studentId: string): Promise<number> {
    return this.unread.execute(studentId);
  }
}
