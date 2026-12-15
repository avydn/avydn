export type OcrRecognizeInput = {
  bytes: Uint8Array;
  mime: string;
};

export type OcrRecognizeResult = {
  text: string;
};

export const OCR_PROVIDER = Symbol('OCR_PROVIDER');

export interface OcrProvider {
  recognize(input: OcrRecognizeInput): Promise<OcrRecognizeResult>;
}
