import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SaveAttemptAnswersDto } from './exam-attempt.dto';

/** Mirrors the global ValidationPipe options used by the app. */
async function errorsFor(payload: unknown) {
  return validate(plainToInstance(SaveAttemptAnswersDto, payload), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
}

describe('SaveAttemptAnswersDto', () => {
  it('accepts an empty answers array so a fresh attempt can autosave (#111)', async () => {
    await expect(errorsFor({ answers: [] })).resolves.toHaveLength(0);
  });

  it('still validates every answer item', async () => {
    await expect(
      errorsFor({ answers: [{ examQuestionId: 'eq1', selectedKey: 'a' }] }),
    ).resolves.toHaveLength(0);

    const missingId = await errorsFor({ answers: [{ selectedKey: 'a' }] });
    expect(missingId).toHaveLength(1);
    expect(missingId[0].property).toBe('answers');

    const wrongType = await errorsFor({ answers: [{ examQuestionId: 42 }] });
    expect(wrongType).toHaveLength(1);
    expect(wrongType[0].property).toBe('answers');
  });

  it('rejects unknown fields and more than the per-save cap', async () => {
    const unknown = await errorsFor({ answers: [], extra: true });
    expect(unknown.map((error) => error.property)).toContain('extra');

    const tooMany = await errorsFor({
      answers: Array.from({ length: 101 }, (_, index) => ({
        examQuestionId: `eq-${index}`,
      })),
    });
    expect(tooMany).toHaveLength(1);
    expect(tooMany[0].property).toBe('answers');
  });
});
