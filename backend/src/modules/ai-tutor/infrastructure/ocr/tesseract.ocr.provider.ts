import { Logger } from '@nestjs/common';
import type { Worker } from 'tesseract.js';
import type {
  OcrProvider,
  OcrRecognizeInput,
  OcrRecognizeResult,
} from './ocr.provider';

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
    this.workerPromise ??= this.createWorker();
    return this.workerPromise;
  }

  private async createWorker() {
    try {
      const tesseract = await import('tesseract.js');
      const worker = await tesseract.createWorker('fas+eng');
      return worker;
    } catch (error) {
      this.logger.warn(error, 'Failed to start Tesseract OCR worker');
      return null;
    }
  }
}
