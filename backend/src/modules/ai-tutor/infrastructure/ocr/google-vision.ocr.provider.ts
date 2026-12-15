import { Logger } from '@nestjs/common';
import type {
  OcrProvider,
  OcrRecognizeInput,
  OcrRecognizeResult,
} from './ocr.provider';

type VisionResponse = {
  responses?: Array<{
    fullTextAnnotation?: { text?: string };
    error?: { message?: string };
  }>;
  error?: { message?: string };
};

export class GoogleVisionOcrProvider implements OcrProvider {
  private readonly logger = new Logger(GoogleVisionOcrProvider.name);

  constructor(private readonly apiKey: string) {}

  async recognize(input: OcrRecognizeInput): Promise<OcrRecognizeResult> {
    const key = this.apiKey.trim();
    if (!key) {
      throw new Error('Google Vision API key missing');
    }

    const response = await fetch(
      `https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: [
            {
              image: { content: Buffer.from(input.bytes).toString('base64') },
              features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
              imageContext: { languageHints: ['fa', 'en'] },
            },
          ],
        }),
        signal: AbortSignal.timeout(20_000),
      },
    );

    const payload = (await response
      .json()
      .catch(() => null)) as VisionResponse | null;
    if (!response.ok) {
      this.logger.warn(
        `Vision HTTP ${response.status}: ${payload?.error?.message ?? 'unknown'}`,
      );
      throw new Error('Google Vision request failed');
    }

    const text =
      payload?.responses?.[0]?.fullTextAnnotation?.text?.trim() ?? '';
    const visionError = payload?.responses?.[0]?.error?.message;
    if (visionError && !text) {
      this.logger.warn(visionError, 'Google Vision returned an error');
      throw new Error(visionError);
    }
    return { text };
  }
}
