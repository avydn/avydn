import type {
  OcrProvider,
  OcrRecognizeInput,
  OcrRecognizeResult,
} from '../infrastructure/ocr/ocr.provider';

export class FakeOcrProvider implements OcrProvider {
  text = 'معادله ایکس به‌علاوه ۲ برابر ۵ است.';
  failWith: Error | null = null;
  calls: OcrRecognizeInput[] = [];

  recognize(input: OcrRecognizeInput): Promise<OcrRecognizeResult> {
    this.calls.push(input);
    if (this.failWith) return Promise.reject(this.failWith);
    return Promise.resolve({ text: this.text });
  }
}
