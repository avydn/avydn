import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import {
  CONVERSATION_REPOSITORY,
  type ConversationRepository,
  type ConversationSummaryRecord,
  type ListConversationsQuery,
  type ListConversationsResult,
} from '../infrastructure/persistence/conversation.repository';
import { assertStudent } from './student-access';

@Injectable()
export class ListConversationsUseCase {
  constructor(
    @Inject(CONVERSATION_REPOSITORY)
    private readonly conversations: ConversationRepository,
  ) {}

  /** Backward-compatible array shape used by existing clients. */
  async execute(authUser: AuthUser): Promise<ConversationSummaryRecord[]> {
    const result = await this.executePage(authUser, { archived: false });
    return result.items;
  }

  async executePage(
    authUser: AuthUser,
    query: ListConversationsQuery = {},
  ): Promise<ListConversationsResult> {
    assertStudent(authUser);
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, query.pageSize ?? 20));
    const q = (query.q ?? '').slice(0, 100);
    return this.conversations.listSummaries(authUser.id, {
      q,
      page,
      pageSize,
      archived: query.archived,
    });
  }
}
