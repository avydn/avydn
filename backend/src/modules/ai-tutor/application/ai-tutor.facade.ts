import { Injectable, Optional } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { MediaFacade } from '../../media/application/media.facade';
import type {
  ConversationRecord,
  ConversationSummaryRecord,
  DailyUsageRecord,
  ListConversationsQuery,
  ListConversationsResult,
  ProgressConversationRecord,
  QuestionEventRecord,
} from '../infrastructure/persistence/conversation.repository';
import { CreateConversationUseCase } from './create-conversation.use-case';
import { DeleteConversationUseCase } from './delete-conversation.use-case';
import { GetConversationUseCase } from './get-conversation.use-case';
import { GetDailyUsageUseCase } from './get-daily-usage.use-case';
import { GetProgressSignalsUseCase } from './get-progress-signals.use-case';
import { hydrateConversationMedia } from './hydrate-media';
import { ListConversationsUseCase } from './list-conversations.use-case';
import {
  GetConversationMessagesUseCase,
  UpdateConversationUseCase,
} from './update-conversation.use-case';
import {
  SendMessageUseCase,
  type TutorStreamEvent,
} from './send-message.use-case';
import {
  UploadAttachmentUseCase,
  type OcrStatusView,
  type UploadedAttachment,
} from './upload-attachment.use-case';

@Injectable()
export class AiTutorFacade {
  constructor(
    private readonly listConversations: ListConversationsUseCase,
    private readonly getConversation: GetConversationUseCase,
    private readonly getDailyUsage: GetDailyUsageUseCase,
    private readonly createConversation: CreateConversationUseCase,
    private readonly sendMessage: SendMessageUseCase,
    private readonly deleteConversation: DeleteConversationUseCase,
    private readonly progressSignals: GetProgressSignalsUseCase,
    private readonly uploadAttachment: UploadAttachmentUseCase,
    private readonly media: MediaFacade,
    @Optional()
    private readonly updateConversationUseCase?: UpdateConversationUseCase,
    @Optional()
    private readonly conversationMessages?: GetConversationMessagesUseCase,
  ) {}

  list(authUser: AuthUser): Promise<ConversationSummaryRecord[]> {
    return this.listConversations.execute(authUser);
  }

  listPage(
    authUser: AuthUser,
    query: ListConversationsQuery,
  ): Promise<ListConversationsResult> {
    return this.listConversations.executePage(authUser, query);
  }

  update(
    authUser: AuthUser,
    id: string,
    patch: { title?: string; archived?: boolean },
  ): Promise<ConversationRecord> {
    if (!this.updateConversationUseCase)
      throw new Error('Conversation update unavailable');
    return this.updateConversationUseCase.execute(authUser, id, patch);
  }

  messages(authUser: AuthUser, id: string, before: Date | null, limit: number) {
    if (!this.conversationMessages)
      throw new Error('Conversation messages unavailable');
    return this.conversationMessages.execute(authUser, id, before, limit);
  }

  async getById(authUser: AuthUser, id: string): Promise<ConversationRecord> {
    const conversation = await this.getConversation.execute(authUser, id);
    return hydrateConversationMedia(this.media, conversation);
  }

  quota(authUser: AuthUser): Promise<DailyUsageRecord> {
    return this.getDailyUsage.execute(authUser);
  }

  async create(
    authUser: AuthUser,
    input: { subject: string; firstMessage?: string },
  ): Promise<ConversationRecord> {
    const conversation = await this.createConversation.execute(authUser, input);
    return hydrateConversationMedia(this.media, conversation);
  }

  async send(
    authUser: AuthUser,
    conversationId: string,
    input: { content?: string; attachmentIds?: string[] },
  ): Promise<ConversationRecord> {
    const conversation = await this.sendMessage.execute(authUser, {
      conversationId,
      content: input.content,
      attachmentIds: input.attachmentIds,
    });
    return hydrateConversationMedia(this.media, conversation);
  }

  async sendStream(
    authUser: AuthUser,
    conversationId: string,
    input: { content?: string; attachmentIds?: string[] },
    options: {
      emit: (event: TutorStreamEvent) => void;
      signal?: AbortSignal;
    },
  ): Promise<void> {
    await this.sendMessage.executeStream(
      authUser,
      {
        conversationId,
        content: input.content,
        attachmentIds: input.attachmentIds,
      },
      {
        signal: options.signal,
        emit: (event) => {
          if (event.event === 'done') {
            options.emit({
              event: 'done',
              data: event.data,
            });
            return;
          }
          options.emit(event);
        },
      },
    );
  }

  upload(
    authUser: AuthUser,
    conversationId: string,
    file: { bytes: Uint8Array; declaredMime?: string; sizeBytes: number },
  ): Promise<UploadedAttachment> {
    return this.uploadAttachment.execute(authUser, {
      conversationId,
      ...file,
    });
  }

  ocrStatus(
    authUser: AuthUser,
    conversationId: string,
    attachmentId: string,
  ): Promise<OcrStatusView> {
    return this.uploadAttachment.getOcrStatus(
      authUser,
      conversationId,
      attachmentId,
    );
  }

  remove(authUser: AuthUser, id: string): Promise<void> {
    return this.deleteConversation.execute(authUser, id);
  }

  listProgressConversations(
    studentId: string,
  ): Promise<ProgressConversationRecord[]> {
    return this.progressSignals.listConversations(studentId);
  }

  listQuestionEvents(
    studentIds: string[],
    since: Date,
  ): Promise<QuestionEventRecord[]> {
    return this.progressSignals.listQuestionEvents(studentIds, since);
  }
}
