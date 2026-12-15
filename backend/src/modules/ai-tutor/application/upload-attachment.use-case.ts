import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { MediaFacade } from '../../media/application/media.facade';
import {
  assertHomeworkImage,
  homeworkObjectKey,
} from '../../media/domain/file-rules';
import { MediaDomainError } from '../../media/domain/media.errors';
import { AiTutorDomainError } from '../domain/ai-tutor.errors';
import {
  CONVERSATION_REPOSITORY,
  type ConversationRepository,
  type MessageAttachmentRecord,
} from '../infrastructure/persistence/conversation.repository';
import { newId } from './ids';
import { assertStudent } from './student-access';

export type UploadedAttachment = {
  id: string;
  mime: string;
  sizeBytes: number;
  signedUrl: string;
};

@Injectable()
export class UploadAttachmentUseCase {
  constructor(
    @Inject(CONVERSATION_REPOSITORY)
    private readonly conversations: ConversationRepository,
    private readonly media: MediaFacade,
  ) {}

  async execute(
    authUser: AuthUser,
    input: {
      conversationId: string;
      bytes: Uint8Array;
      declaredMime?: string;
      sizeBytes: number;
    },
  ): Promise<UploadedAttachment> {
    assertStudent(authUser);

    const conversation = await this.conversations.findByIdForStudent(
      input.conversationId,
      authUser.id,
    );
    if (!conversation) {
      throw new AiTutorDomainError('NOT_FOUND', 'گفتگو پیدا نشد.');
    }

    let mime;
    try {
      mime = assertHomeworkImage({
        bytes: input.bytes,
        declaredMime: input.declaredMime,
        sizeBytes: input.sizeBytes,
      });
    } catch (error) {
      if (error instanceof MediaDomainError) {
        throw new AiTutorDomainError(
          error.code === 'VALIDATION' ? 'VALIDATION' : 'STORAGE_UNAVAILABLE',
          error.message,
        );
      }
      throw error;
    }

    const pending = await this.conversations.listUnlinkedAttachments(
      conversation.id,
    );
    for (const previous of pending) {
      await this.media.deleteObject(previous.objectKey);
      await this.conversations.deleteAttachment(previous.id);
    }

    const id = newId();
    const objectKey = homeworkObjectKey({
      userId: authUser.id,
      conversationId: conversation.id,
      attachmentId: id,
      mime,
    });

    try {
      await this.media.putObject({
        key: objectKey,
        body: input.bytes,
        mime,
      });
    } catch (error) {
      if (error instanceof MediaDomainError) {
        throw new AiTutorDomainError(
          error.code === 'STORAGE_UNAVAILABLE'
            ? 'STORAGE_UNAVAILABLE'
            : 'VALIDATION',
          error.message,
        );
      }
      throw error;
    }

    await this.conversations.createAttachment({
      id,
      conversationId: conversation.id,
      objectKey,
      mime,
      sizeBytes: input.sizeBytes,
    });

    const signedUrl = await this.media.getSignedGetUrl(objectKey);
    return {
      id,
      mime,
      sizeBytes: input.sizeBytes,
      signedUrl,
    };
  }
}

export function toPublicAttachment(row: MessageAttachmentRecord): {
  id: string;
  mime: string;
  sizeBytes: number;
  signedUrl: string | null;
  ocrStatus: string;
} {
  return {
    id: row.id,
    mime: row.mime,
    sizeBytes: row.sizeBytes,
    signedUrl: row.signedUrl ?? null,
    ocrStatus: row.ocrStatus,
  };
}
