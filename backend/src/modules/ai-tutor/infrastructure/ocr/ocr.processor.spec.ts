import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import {
  OcrJobError,
  ProcessOcrJobUseCase,
} from '../../application/process-ocr-job.use-case';
import {
  OCR_DEFAULT_MAX_ATTEMPTS,
  OCR_QUEUE_NAME,
  type OcrJobData,
} from './ocr-queue';
import { OcrProcessor } from './ocr.processor';

// Metadata keys set by @Processor() in @nestjs/bullmq (not re-exported).
const PROCESSOR_METADATA = 'bullmq:processor_metadata';
const WORKER_METADATA = 'bullmq:worker_metadata';

const DATA: OcrJobData = {
  attachmentId: '11111111-1111-1111-1111-111111111111',
  conversationId: '22222222-2222-2222-2222-222222222222',
  userId: '33333333-3333-3333-3333-333333333333',
};

function jobOf(overrides: Record<string, unknown> = {}): Job<OcrJobData> {
  return {
    data: DATA,
    attemptsMade: 0,
    opts: {},
    ...overrides,
  } as unknown as Job<OcrJobData>;
}

type ExecuteFn = (
  data: OcrJobData,
  attempt: { number: number; maxAttempts: number },
) => Promise<unknown>;

describe('OcrProcessor (#139)', () => {
  let execute: jest.Mock<Promise<unknown>, Parameters<ExecuteFn>>;
  let processor: OcrProcessor;

  beforeEach(() => {
    execute = jest.fn<Promise<unknown>, Parameters<ExecuteFn>>();
    execute.mockResolvedValue({ status: 'ok' });
    processor = new OcrProcessor({
      execute,
    } as unknown as ProcessOcrJobUseCase);
  });

  it('is registered on the OCR queue with bounded concurrency', () => {
    expect(Reflect.getMetadata(PROCESSOR_METADATA, OcrProcessor)).toMatchObject(
      { name: OCR_QUEUE_NAME },
    );
    expect(Reflect.getMetadata(WORKER_METADATA, OcrProcessor)).toMatchObject({
      concurrency: 2,
    });
  });

  it('delegates the job payload to ProcessOcrJobUseCase as the first attempt', async () => {
    await expect(processor.process(jobOf())).resolves.toBeUndefined();

    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith(DATA, {
      number: 1,
      maxAttempts: OCR_DEFAULT_MAX_ATTEMPTS,
    });
  });

  it('maps attemptsMade to a 1-based attempt number and forwards the job attempt budget', async () => {
    await processor.process(jobOf({ attemptsMade: 1, opts: { attempts: 3 } }));

    expect(execute).toHaveBeenCalledWith(DATA, { number: 2, maxAttempts: 3 });
  });

  it('propagates the sanitized OCR error so BullMQ can retry the job', async () => {
    execute.mockRejectedValue(new OcrJobError('OCR_FAILED'));

    await expect(processor.process(jobOf())).rejects.toMatchObject({
      name: 'OcrJobError',
      code: 'OCR_FAILED',
    });
  });

  it('logs a failed job with attachment, attempt count and sanitized message', () => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    try {
      processor.onFailed(jobOf({ attemptsMade: 2 }), new Error('OCR_FAILED'));

      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining(
          'attachment=11111111-1111-1111-1111-111111111111',
        ),
      );
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('attempts=2'));
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('error=OCR_FAILED'),
      );
    } finally {
      warn.mockRestore();
    }
  });
});
