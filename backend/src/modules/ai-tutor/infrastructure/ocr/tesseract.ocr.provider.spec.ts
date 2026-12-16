import { Logger } from '@nestjs/common';
import { existsSync } from 'fs';
import { join } from 'path';
import { TesseractOcrProvider } from './tesseract.ocr.provider';

const mockCreateWorker = jest.fn();

jest.mock('tesseract.js', () => ({
  createWorker: mockCreateWorker,
}));

const INPUT = { bytes: Uint8Array.from([1, 2, 3]), mime: 'image/png' };

function fakeWorker(text: string) {
  return {
    recognize: jest.fn(() => Promise.resolve({ data: { text } })),
  };
}

describe('TesseractOcrProvider (#22 offline tessdata)', () => {
  beforeEach(() => {
    mockCreateWorker.mockReset();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates the worker once with the bundled local tessdata (no runtime download)', async () => {
    const worker = fakeWorker(' سلام دنیا ');
    mockCreateWorker.mockResolvedValue(worker);
    const provider = new TesseractOcrProvider();

    await expect(provider.recognize(INPUT)).resolves.toEqual({
      text: 'سلام دنیا',
    });
    await expect(provider.recognize(INPUT)).resolves.toEqual({
      text: 'سلام دنیا',
    });

    expect(mockCreateWorker).toHaveBeenCalledTimes(1);
    expect(mockCreateWorker).toHaveBeenCalledWith(
      'fas+eng',
      1,
      expect.objectContaining({ gzip: false }),
    );
    const calls = mockCreateWorker.mock.calls as unknown as Array<
      [string, number, { langPath: string; cachePath: string; gzip: boolean }]
    >;
    const options = calls[0][2];
    expect(options.cachePath).toBe(options.langPath);
    expect(options.langPath.endsWith('tessdata')).toBe(true);
    expect(existsSync(join(options.langPath, 'fas.traineddata'))).toBe(true);
    expect(existsSync(join(options.langPath, 'eng.traineddata'))).toBe(true);
  });

  it('retries worker creation on the next request after a failed start', async () => {
    mockCreateWorker
      .mockRejectedValueOnce(new Error('worker start failed'))
      .mockResolvedValueOnce(fakeWorker('متن عکس'));
    const provider = new TesseractOcrProvider();

    await expect(provider.recognize(INPUT)).rejects.toThrow(
      'Tesseract worker unavailable',
    );
    await expect(provider.recognize(INPUT)).resolves.toEqual({
      text: 'متن عکس',
    });

    expect(mockCreateWorker).toHaveBeenCalledTimes(2);
  });
});
