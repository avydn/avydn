import { Logger } from '@nestjs/common';
import { existsSync } from 'fs';
import { join } from 'path';
import type { Worker } from 'tesseract.js';
import type {
  OcrProvider,
  OcrRecognizeInput,
  OcrRecognizeResult,
} from './ocr.provider';

/**
 * Bundled tessdata directory (#22): the fas+eng traineddata files are
 * committed in-repo (./tessdata, copied to dist by nest-cli assets) so
 * production OCR never downloads language data at runtime — the target
 * server may have no route to the tesseract.js CDN. Resolved like the
 * Persian PDF font: __dirname first (src in dev/tests, dist in the image),
 * then cwd-relative paths.
 */
function resolveTessdataPath(): string {
  const candidates = [
    join(__dirname, 'tessdata'),
    join(process.cwd(), 'src/modules/ai-tutor/infrastructure/ocr/tessdata'),
    join(process.cwd(), 'dist/modules/ai-tutor/infrastructure/ocr/tessdata'),
    join(process.cwd(), 'modules/ai-tutor/infrastructure/ocr/tessdata'),
  ];
  return (
    candidates.find((path) => existsSync(join(path, 'eng.traineddata'))) ??
    candidates[0]
  );
}

export class TesseractOcrProvider implements OcrProvider {
  private readonly logger = new Logger(TesseractOcrProvider.name);
  private workerPromise: Promise<Worker | null> | null = null;

  async recognize(input: OcrRecognizeInput): Promise<OcrRecognizeResult> {
    const worker = await this.getWorker();
    if (!worker) {
      throw new Error('Tesseract worker unavailable');
    }
    const result = await worker.recognize(Buffer.from(input.bytes));
    return { text: (result.data.text ?? '').trim() };
  }

  private getWorker() {
    if (!this.workerPromise) {
      this.workerPromise = this.createWorker().then((worker) => {
        if (!worker) {
          // A failed start must not poison later requests (#22): drop the
          // cached promise so the next recognize() retries worker creation.
          this.workerPromise = null;
        }
        return worker;
      });
    }
    return this.workerPromise;
  }

  private async createWorker() {
    try {
      const tesseract = await import('tesseract.js');
      const tessdataPath = resolveTessdataPath();
      // OEM 1 = LSTM_ONLY (the tesseract.js default). langPath and cachePath
      // both point at the bundled tessdata: the worker reads the committed
      // files locally and never fetches from the network.
      const worker = await tesseract.createWorker('fas+eng', 1, {
        langPath: tessdataPath,
        cachePath: tessdataPath,
        gzip: false,
      });
      return worker;
    } catch (error) {
      this.logger.warn(error, 'Failed to start Tesseract OCR worker');
      return null;
    }
  }
}
