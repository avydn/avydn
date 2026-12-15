import {
  OCR_DEFAULT_MAX_ATTEMPTS,
  ocrJobIdFor,
  type OcrEnqueueResult,
  type OcrJobData,
  type OcrQueuePort,
} from '../infrastructure/ocr/ocr-queue';

export type FakeOcrQueueHandler = (
  data: OcrJobData,
  attempt: { number: number; maxAttempts: number },
) => Promise<unknown>;

/**
 * In-memory OCR queue for tests and NODE_ENV=test (#7): records enqueues
 * (deduped by attachment id, mirroring the BullMQ jobId) and runs the
 * registered handler on flush() — on demand in specs, or automatically
 * (microtask) when autoProcess is on, as in the test-env module wiring.
 */
export class FakeOcrQueuePort implements OcrQueuePort {
  readonly enqueues: OcrJobData[] = [];
  failEnqueue: Error | null = null;
  autoProcess = false;

  private handler: FakeOcrQueueHandler | null = null;
  private readonly pending = new Map<string, OcrJobData>();
  private flushing: Promise<void> | null = null;

  setHandler(handler: FakeOcrQueueHandler): void {
    this.handler = handler;
  }

  get pendingCount(): number {
    return this.pending.size;
  }

  enqueue(data: OcrJobData): Promise<OcrEnqueueResult> {
    if (this.failEnqueue) return Promise.reject(this.failEnqueue);
    const jobId = ocrJobIdFor(data.attachmentId);
    if (!this.pending.has(jobId)) {
      this.pending.set(jobId, data);
      this.enqueues.push(data);
    }
    if (this.autoProcess && this.handler) {
      queueMicrotask(() => {
        void this.flush().catch(() => undefined);
      });
    }
    return Promise.resolve({ jobId, status: 'queued' });
  }

  async flush(): Promise<void> {
    if (this.flushing) return this.flushing;
    this.flushing = this.drain().finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }

  private async drain(): Promise<void> {
    if (!this.handler) return;
    const jobs = [...this.pending.values()];
    this.pending.clear();
    for (const data of jobs) {
      for (let attempt = 1; attempt <= OCR_DEFAULT_MAX_ATTEMPTS; attempt += 1) {
        try {
          await this.handler(data, {
            number: attempt,
            maxAttempts: OCR_DEFAULT_MAX_ATTEMPTS,
          });
          break;
        } catch {
          // Mirror BullMQ: a thrown (sanitized) error retries until the
          // attempt budget is exhausted; the use-case persists the state.
        }
      }
    }
  }
}
