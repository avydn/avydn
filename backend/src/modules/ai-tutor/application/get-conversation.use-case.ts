import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { AiTutorDomainError } from '../domain/ai-tutor.errors';
import {
  CONVERSATION_REPOSITORY,
  type ConversationRecord,
  type ConversationRepository,
} from '../infrastructure/persistence/conversation.repository';
import { assertStudent } from './student-access';

@Injectable()
export class GetConversationUseCase {
  constructor(
    @Inject(CONVERSATION_REPOSITORY)
    private readonly conversations: ConversationRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    conversationId: string,
  ): Promise<ConversationRecord> {
    assertStudent(authUser);
    const conversation = await this.conversations.findByIdForStudent(
      conversationId,
      authUser.id,
    );
    if (!conversation) {
      throw new AiTutorDomainError('NOT_FOUND', 'گفتگو پیدا نشد.');
    }
    return conversation;
  }
}
