import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import {
  OCR_DEFAULT_BACKOFF_MS,
  OCR_DEFAULT_MAX_ATTEMPTS,
  OCR_QUEUE_NAME,
  ocrJobIdFor,
  type OcrEnqueueResult,
  type OcrJobData,
  type OcrQueuePort,
} from './ocr-queue';

/** How long enqueue waits for Redis before the caller degrades gracefully. */
const ENQUEUE_TIMEOUT_MS = 3000;

/**
 * BullMQ/Redis OCR queue (#7). Job id is the attachment id, so duplicate
 * enqueues (upload + send-message recovery) collapse into one job.
 * Retries: bounded attempts with exponential backoff (env-tunable).
 */
@Injectable()
export class BullMqOcrQueuePort implements OcrQueuePort {
  private readonly maxAttempts: number;
  private readonly backoffMs: number;

  constructor(
    @InjectQueue(OCR_QUEUE_NAME) private readonly queue: Queue<OcrJobData>,
    private readonly config: ConfigService,
  ) {
    this.maxAttempts =
      config.get<number>('app.ocr.maxAttempts') ?? OCR_DEFAULT_MAX_ATTEMPTS;
    this.backoffMs =
      config.get<number>('app.ocr.backoffMs') ?? OCR_DEFAULT_BACKOFF_MS;
  }

  async enqueue(data: OcrJobData): Promise<OcrEnqueueResult> {
    const jobId = ocrJobIdFor(data.attachmentId);
    const add = this.queue.add('recognize', data, {
      jobId,
      attempts: this.maxAttempts,
      backoff: { type: 'exponential', delay: this.backoffMs },
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 100 },
    });
    // Attach the swallow handler immediately, before racing: if the
    // timeout wins, a later rejection of `add` can never surface as an
    // unhandled rejection. The race below still observes a fast failure.
    add.catch(() => undefined);
    // Redis down must not hang the upload request: time out and let the
    // caller leave the attachment `pending` (send-message re-enqueues).
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        add,
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(
            () => reject(new Error('OCR_QUEUE_UNAVAILABLE')),
            ENQUEUE_TIMEOUT_MS,
          );
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
    return { jobId, status: 'queued' };
  }
}
