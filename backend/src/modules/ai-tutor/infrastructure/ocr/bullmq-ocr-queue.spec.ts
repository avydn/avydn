import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import { BullMqOcrQueuePort } from './bullmq-ocr-queue';
import {
  OCR_DEFAULT_BACKOFF_MS,
  OCR_DEFAULT_MAX_ATTEMPTS,
  type OcrJobData,
} from './ocr-queue';

const DATA: OcrJobData = {
  attachmentId: '11111111-1111-1111-1111-111111111111',
  conversationId: '22222222-2222-2222-2222-222222222222',
  userId: '33333333-3333-3333-3333-333333333333',
};

/** Enqueue timeout in bullmq-ocr-queue.ts (not exported). */
const ENQUEUE_TIMEOUT_MS = 3000;

type AddArgs = [string, OcrJobData, Record<string, unknown>];

function config(values: Record<string, number> = {}): ConfigService {
  return {
    get: (key: string) => values[key],
  } as unknown as ConfigService;
}

describe('BullMqOcrQueuePort (#139)', () => {
  let add: jest.Mock<Promise<unknown>, AddArgs>;
  let queue: Queue<OcrJobData>;

  beforeEach(() => {
    add = jest.fn<Promise<unknown>, AddArgs>();
    queue = { add } as unknown as Queue<OcrJobData>;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('enqueues a recognize job keyed by the attachment id and reports it queued', async () => {
    add.mockResolvedValue({ id: DATA.attachmentId });
    const port = new BullMqOcrQueuePort(queue, config());

    await expect(port.enqueue(DATA)).resolves.toEqual({
      jobId: DATA.attachmentId,
      status: 'queued',
    });

    expect(add).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledWith(
      'recognize',
      DATA,
      expect.objectContaining({
        jobId: DATA.attachmentId,
        attempts: OCR_DEFAULT_MAX_ATTEMPTS,
        backoff: { type: 'exponential', delay: OCR_DEFAULT_BACKOFF_MS },
      }),
    );
  });

  it('collapses duplicate enqueues through the deterministic job id', async () => {
    add.mockResolvedValue({});
    const port = new BullMqOcrQueuePort(queue, config());

    await port.enqueue(DATA);
    await port.enqueue({ ...DATA });
    await port.enqueue({ ...DATA, attachmentId: 'another-attachment' });

    const jobIds = add.mock.calls.map(([, , opts]) => opts.jobId);
    expect(jobIds).toEqual([
      DATA.attachmentId,
      DATA.attachmentId,
      'another-attachment',
    ]);
  });

  it('uses the configured attempt budget and backoff delay', async () => {
    add.mockResolvedValue({});
    const port = new BullMqOcrQueuePort(
      queue,
      config({ 'app.ocr.maxAttempts': 5, 'app.ocr.backoffMs': 250 }),
    );

    await port.enqueue(DATA);

    expect(add).toHaveBeenCalledWith(
      'recognize',
      DATA,
      expect.objectContaining({
        attempts: 5,
        backoff: { type: 'exponential', delay: 250 },
      }),
    );
  });

  it('propagates a fast enqueue failure to the caller', async () => {
    add.mockRejectedValue(new Error('redis down'));
    const port = new BullMqOcrQueuePort(queue, config());

    await expect(port.enqueue(DATA)).rejects.toThrow('redis down');
  });

  it('times out when Redis never answers the enqueue', async () => {
    jest.useFakeTimers();
    add.mockReturnValue(new Promise(() => undefined));
    const port = new BullMqOcrQueuePort(queue, config());

    const enqueue = port.enqueue(DATA);
    const assertion = expect(enqueue).rejects.toThrow('OCR_QUEUE_UNAVAILABLE');
    await jest.advanceTimersByTimeAsync(ENQUEUE_TIMEOUT_MS);

    await assertion;
  });

  it('clears the enqueue timeout once the job is added', async () => {
    jest.useFakeTimers();
    add.mockResolvedValue({});
    const port = new BullMqOcrQueuePort(queue, config());

    await port.enqueue(DATA);

    expect(jest.getTimerCount()).toBe(0);
  });

  it('swallows a late add rejection after the enqueue timed out', async () => {
    jest.useFakeTimers();
    let rejectAdd!: (error: Error) => void;
    add.mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectAdd = reject;
      }),
    );
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);
    const port = new BullMqOcrQueuePort(queue, config());

    try {
      const enqueue = port.enqueue(DATA);
      const assertion = expect(enqueue).rejects.toThrow(
        'OCR_QUEUE_UNAVAILABLE',
      );
      await jest.advanceTimersByTimeAsync(ENQUEUE_TIMEOUT_MS);
      await assertion;

      rejectAdd(new Error('late redis failure'));
      jest.useRealTimers();
      await new Promise((resolve) => setImmediate(resolve));

      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
      jest.useRealTimers();
    }
  });
});
