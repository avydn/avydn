import { Inject, Injectable } from '@nestjs/common';
import {
  CONVERSATION_REPOSITORY,
  type ConversationRepository,
  type ProgressConversationRecord,
  type QuestionEventRecord,
} from '../infrastructure/persistence/conversation.repository';

@Injectable()
export class GetProgressSignalsUseCase {
  constructor(
    @Inject(CONVERSATION_REPOSITORY)
    private readonly conversations: ConversationRepository,
  ) {}

  listConversations(studentId: string): Promise<ProgressConversationRecord[]> {
    return this.conversations.listProgressConversations(studentId);
  }

  listQuestionEvents(
    studentIds: string[],
    since: Date,
  ): Promise<QuestionEventRecord[]> {
    return this.conversations.listQuestionEvents(studentIds, since);
  }
}
