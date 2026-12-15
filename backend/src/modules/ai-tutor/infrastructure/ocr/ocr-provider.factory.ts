import type { ConfigService } from '@nestjs/config';
import { FakeOcrProvider } from '../../testing/fake-ocr.provider';
import { GoogleVisionOcrProvider } from './google-vision.ocr.provider';
import type { OcrProvider } from './ocr.provider';
import { TesseractOcrProvider } from './tesseract.ocr.provider';

/**
 * OCR provider selection (#7 keeps the pre-existing semantics): test env or
 * OCR_PROVIDER=fake → fake; google-vision only with an API key; otherwise
 * tesseract.
 */
export function createOcrProvider(config: ConfigService): OcrProvider {
  const nodeEnv = config.get<string>('app.nodeEnv') ?? 'development';
  const provider = config.get<string>('app.ocr.provider') ?? 'tesseract';
  const visionKey = (
    config.get<string>('app.ocr.googleVisionApiKey') ?? ''
  ).trim();
  if (nodeEnv === 'test' || provider === 'fake') {
    return new FakeOcrProvider();
  }
  if (provider === 'google-vision' && visionKey) {
    return new GoogleVisionOcrProvider(visionKey);
  }
  return new TesseractOcrProvider();
}
