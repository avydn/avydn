import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { AiTutorDomainError } from '../domain/ai-tutor.errors';
import {
  CONVERSATION_REPOSITORY,
  type ConversationRepository,
} from '../infrastructure/persistence/conversation.repository';
import { assertStudent } from './student-access';

@Injectable()
export class DeleteConversationUseCase {
  constructor(
    @Inject(CONVERSATION_REPOSITORY)
    private readonly conversations: ConversationRepository,
  ) {}

  async execute(authUser: AuthUser, conversationId: string): Promise<void> {
    assertStudent(authUser);
    const deleted = await this.conversations.deleteForStudent(
      conversationId,
      authUser.id,
    );
    if (!deleted) {
      throw new AiTutorDomainError('NOT_FOUND', 'گفتگو پیدا نشد.');
    }
  }
}
