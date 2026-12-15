// Async OCR queue contract (#7). The BullMQ/Redis implementation lives in
// bullmq-ocr-queue.ts; unit tests and NODE_ENV=test use the in-memory fake
// (testing/fake-ocr-queue.ts) so no Redis is needed there.

export const OCR_QUEUE_NAME = 'ocr';
export const OCR_QUEUE_PORT = Symbol('OCR_QUEUE_PORT');

export const OCR_DEFAULT_MAX_ATTEMPTS = 3;
export const OCR_DEFAULT_BACKOFF_MS = 1000;

export type OcrJobData = {
  attachmentId: string;
  conversationId: string;
  userId: string;
};

export type OcrEnqueueResult = {
  jobId: string;
  status: 'queued';
};

export interface OcrQueuePort {
  enqueue(data: OcrJobData): Promise<OcrEnqueueResult>;
}

/** Deterministic BullMQ job id: one OCR job per attachment (idempotent). */
export function ocrJobIdFor(attachmentId: string): string {
  return attachmentId;
}
