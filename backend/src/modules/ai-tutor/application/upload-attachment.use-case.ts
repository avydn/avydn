import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { MediaFacade } from '../../media/application/media.facade';
import {
  assertHomeworkImage,
  homeworkObjectKey,
} from '../../media/domain/file-rules';
import { MediaDomainError } from '../../media/domain/media.errors';
import { AiTutorDomainError } from '../domain/ai-tutor.errors';
import {
  OCR_QUEUE_PORT,
  type OcrQueuePort,
} from '../infrastructure/ocr/ocr-queue';
import {
  CONVERSATION_REPOSITORY,
  type ConversationRepository,
  type MessageAttachmentRecord,
  type OcrStatus,
} from '../infrastructure/persistence/conversation.repository';
import { newId } from './ids';
import { assertStudent } from './student-access';

export type UploadedAttachment = {
  id: string;
  mime: string;
  sizeBytes: number;
  signedUrl: string;
  ocrStatus: OcrStatus;
  ocrAttempts: number;
};

export type OcrStatusView = {
  attachmentId: string;
  conversationId: string;
  status: OcrStatus;
  attempts: number;
  errorCode: string | null;
  jobId: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
};

@Injectable()
export class UploadAttachmentUseCase {
  private readonly logger = new Logger(UploadAttachmentUseCase.name);

  constructor(
    @Inject(CONVERSATION_REPOSITORY)
    private readonly conversations: ConversationRepository,
    private readonly media: MediaFacade,
    @Optional()
    @Inject(OCR_QUEUE_PORT)
    private readonly ocrQueue?: OcrQueuePort,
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

    // Async OCR (#7): enqueue after the attachment row exists so the worker
    // can load it. A queue outage must not fail the upload — the attachment
    // stays `pending` and send-message re-enqueues (job id is deduped).
    if (this.ocrQueue) {
      try {
        const { jobId } = await this.ocrQueue.enqueue({
          attachmentId: id,
          conversationId: conversation.id,
          userId: authUser.id,
        });
        await this.conversations.updateAttachmentOcr({
          id,
          ocrText: null,
          ocrStatus: 'pending',
          ocrJobId: jobId,
        });
      } catch {
        this.logger.warn(`ocr enqueue unavailable attachment=${id}`);
      }
    }

    const signedUrl = await this.media.getSignedGetUrl(objectKey);
    return {
      id,
      mime,
      sizeBytes: input.sizeBytes,
      signedUrl,
      ocrStatus: 'pending' as const,
      ocrAttempts: 0,
    };
  }

  /** Trackable OCR status for one attachment owned by the student (#7). */
  async getOcrStatus(
    authUser: AuthUser,
    conversationId: string,
    attachmentId: string,
  ): Promise<OcrStatusView> {
    assertStudent(authUser);
    const row = await this.conversations.findAttachmentForStudent(
      attachmentId,
      authUser.id,
    );
    if (!row || row.conversationId !== conversationId) {
      throw new AiTutorDomainError('NOT_FOUND', 'پیوست پیدا نشد.');
    }
    return {
      attachmentId: row.id,
      conversationId: row.conversationId,
      status: row.ocrStatus,
      attempts: row.ocrAttempts,
      errorCode: row.ocrErrorCode,
      jobId: row.ocrJobId,
      startedAt: row.ocrStartedAt?.toISOString() ?? null,
      finishedAt: row.ocrFinishedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }
}

export function toPublicAttachment(row: MessageAttachmentRecord): {
  id: string;
  mime: string;
  sizeBytes: number;
  signedUrl: string | null;
  ocrStatus: string;
  ocrAttempts: number;
  ocrErrorCode: string | null;
} {
  return {
    id: row.id,
    mime: row.mime,
    sizeBytes: row.sizeBytes,
    signedUrl: row.signedUrl ?? null,
    ocrStatus: row.ocrStatus,
    ocrAttempts: row.ocrAttempts,
    ocrErrorCode: row.ocrErrorCode,
  };
}
