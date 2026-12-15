import { Inject, Injectable, Logger } from '@nestjs/common';
import { MediaFacade } from '../../media/application/media.facade';
import { MAX_HOMEWORK_IMAGE_BYTES } from '../../media/domain/file-rules';
import {
  OCR_PROVIDER,
  type OcrProvider,
} from '../infrastructure/ocr/ocr.provider';
import { ocrJobIdFor, type OcrJobData } from '../infrastructure/ocr/ocr-queue';
import {
  CONVERSATION_REPOSITORY,
  type ConversationRepository,
} from '../infrastructure/persistence/conversation.repository';

export type OcrErrorCode = 'OCR_FAILED' | 'OCR_EMPTY' | 'OCR_TOO_LARGE';

/** Sanitized failure: the message is only the code, never file contents. */
export class OcrJobError extends Error {
  readonly code: OcrErrorCode;
  constructor(code: OcrErrorCode) {
    super(code);
    this.name = 'OcrJobError';
    this.code = code;
  }
}

export type ProcessOcrJobResult = {
  status: 'ok' | 'failed' | 'skipped';
};

/**
 * Executes one OCR attempt for an attachment (#7). Called by the BullMQ
 * worker (retries via queue attempts/backoff) and by the fake queue in
 * tests. Intermediate failures stay `processing` + sanitized error code so
 * BullMQ can retry; only the last attempt lands in `failed`.
 */
@Injectable()
export class ProcessOcrJobUseCase {
  private readonly logger = new Logger(ProcessOcrJobUseCase.name);

  constructor(
    @Inject(CONVERSATION_REPOSITORY)
    private readonly conversations: ConversationRepository,
    @Inject(OCR_PROVIDER)
    private readonly ocr: OcrProvider,
    private readonly media: MediaFacade,
  ) {}

  async execute(
    data: OcrJobData,
    attempt: { number: number; maxAttempts: number },
  ): Promise<ProcessOcrJobResult> {
    const row = await this.conversations.findAttachmentForStudent(
      data.attachmentId,
      data.userId,
    );
    // Deleted attachment or a job addressed to another user: drop quietly
    // instead of retrying a job that can never succeed.
    if (!row || row.conversationId !== data.conversationId) {
      return { status: 'skipped' };
    }
    // Idempotent redelivery: a finished attachment is never re-OCR'd.
    if (row.ocrStatus === 'ok' && row.ocrText) {
      return { status: 'ok' };
    }

    const jobId = row.ocrJobId ?? ocrJobIdFor(row.id);
    const isLastAttempt = attempt.number >= attempt.maxAttempts;

    if (row.sizeBytes > MAX_HOMEWORK_IMAGE_BYTES) {
      await this.conversations.updateAttachmentOcr({
        id: row.id,
        ocrText: null,
        ocrStatus: 'failed',
        ocrAttempts: attempt.number,
        ocrErrorCode: 'OCR_TOO_LARGE',
        ocrJobId: jobId,
        ocrStartedAt: row.ocrStartedAt ?? new Date(),
        ocrFinishedAt: new Date(),
      });
      this.logger.warn(
        `ocr too_large attachment=${row.id} attempt=${attempt.number}`,
      );
      return { status: 'failed' };
    }

    await this.conversations.updateAttachmentOcr({
      id: row.id,
      ocrText: row.ocrText,
      ocrStatus: 'processing',
      ocrAttempts: attempt.number,
      ocrErrorCode: null,
      ocrJobId: jobId,
      ocrStartedAt: new Date(),
      ocrFinishedAt: null,
    });

    try {
      const bytes = await this.media.getObject(row.objectKey);
      const result = await this.ocr.recognize({
        bytes,
        mime: row.mime,
      });
      const text = result.text.trim();
      if (!text) {
        throw new OcrJobError('OCR_EMPTY');
      }
      await this.conversations.updateAttachmentOcr({
        id: row.id,
        ocrText: text,
        ocrStatus: 'ok',
        ocrAttempts: attempt.number,
        ocrErrorCode: null,
        ocrJobId: jobId,
        ocrFinishedAt: new Date(),
      });
      return { status: 'ok' };
    } catch (error) {
      const code: OcrErrorCode =
        error instanceof OcrJobError ? error.code : 'OCR_FAILED';
      this.logger.warn(
        `ocr ${code.toLowerCase()} attachment=${row.id} attempt=${attempt.number}/${attempt.maxAttempts}`,
      );
      await this.conversations.updateAttachmentOcr({
        id: row.id,
        ocrText: null,
        ocrStatus: isLastAttempt ? 'failed' : 'processing',
        ocrAttempts: attempt.number,
        ocrErrorCode: code,
        ocrJobId: jobId,
        ocrFinishedAt: isLastAttempt ? new Date() : null,
      });
      // Throwing the sanitized error lets BullMQ apply its retry/backoff
      // policy; the message carries only the code.
      throw new OcrJobError(code);
    }
  }
}
