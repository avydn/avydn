import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { ProcessOcrJobUseCase } from '../../application/process-ocr-job.use-case';
import {
  OCR_DEFAULT_MAX_ATTEMPTS,
  OCR_QUEUE_NAME,
  type OcrJobData,
} from './ocr-queue';

/**
 * BullMQ worker for OCR jobs (#7). Registered only outside NODE_ENV=test
 * (see AiTutorModule); in tests ProcessOcrJobUseCase is driven directly
 * through the fake queue.
 */
@Processor(OCR_QUEUE_NAME, { concurrency: 2 })
export class OcrProcessor extends WorkerHost {
  private readonly logger = new Logger(OcrProcessor.name);

  constructor(private readonly processOcrJob: ProcessOcrJobUseCase) {
    super();
  }

  async process(job: Job<OcrJobData>): Promise<void> {
    const maxAttempts = job.opts.attempts ?? OCR_DEFAULT_MAX_ATTEMPTS;
    await this.processOcrJob.execute(job.data, {
      number: job.attemptsMade + 1,
      maxAttempts,
    });
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<OcrJobData>, error: Error): void {
    // Sanitized: job failures carry only an OCR_* code as the message.
    this.logger.warn(
      `ocr job failed attachment=${job?.data?.attachmentId} attempts=${job?.attemptsMade} error=${error.message}`,
    );
  }
}
