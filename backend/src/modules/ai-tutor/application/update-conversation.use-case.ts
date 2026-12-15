import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { validateConversationTitle } from '../domain/conversation-title';
import { AiTutorDomainError } from '../domain/ai-tutor.errors';
import {
  CONVERSATION_REPOSITORY,
  type ConversationRecord,
  type ConversationRepository,
} from '../infrastructure/persistence/conversation.repository';
import { assertStudent } from './student-access';

@Injectable()
export class UpdateConversationUseCase {
  constructor(
    @Inject(CONVERSATION_REPOSITORY)
    private readonly conversations: ConversationRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    id: string,
    patch: { title?: string; archived?: boolean },
  ): Promise<ConversationRecord> {
    assertStudent(authUser);
    let normalized: { title?: string } = {};
    if (patch.title !== undefined) {
      try {
        normalized = { title: validateConversationTitle(patch.title) };
      } catch {
        throw new AiTutorDomainError(
          'VALIDATION',
          'عنوان گفتگو باید بین ۲ تا ۱۲۰ نویسه باشد.',
        );
      }
    }
    if (Object.keys(normalized).length === 0 && patch.archived === undefined) {
      throw new AiTutorDomainError('VALIDATION', 'تغییری ارسال نشد.');
    }
    const updated = await this.conversations.updateConversation(
      id,
      authUser.id,
      {
        ...normalized,
        ...(patch.archived !== undefined ? { archived: patch.archived } : {}),
      },
    );
    if (!updated) {
      throw new AiTutorDomainError('NOT_FOUND', 'گفتگو پیدا نشد.');
    }
    return updated;
  }
}

@Injectable()
export class GetConversationMessagesUseCase {
  constructor(
    @Inject(CONVERSATION_REPOSITORY)
    private readonly conversations: ConversationRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    id: string,
    before: Date | null,
    limit: number,
  ) {
    assertStudent(authUser);
    const messages = await this.conversations.listMessagesPage(
      id,
      authUser.id,
      {
        before: before ?? undefined,
        limit: Math.min(50, Math.max(1, limit)),
      },
    );
    return messages.map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      createdAt: message.createdAt.toISOString(),
      attachments: (message.attachments ?? []).map((attachment) => ({
        id: attachment.id,
        mime: attachment.mime,
        sizeBytes: attachment.sizeBytes,
        signedUrl: attachment.signedUrl ?? null,
        ocrStatus: attachment.ocrStatus,
      })),
    }));
  }
}
