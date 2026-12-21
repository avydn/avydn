import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateExamDto } from './exam.dto';

const UUID_A = '11111111-1111-4111-8111-111111111111';
const UUID_B = '22222222-2222-4222-8222-222222222222';

function payload(questionIds: unknown) {
  return {
    title: 'آزمون فصل ۳ ریاضی',
    grade: 9,
    subject: 'math',
    questionIds,
  };
}

/** Mirrors the global ValidationPipe options used by the app. */
async function errorsFor(questionIds: unknown) {
  return validate(plainToInstance(CreateExamDto, payload(questionIds)), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
}

function questionIdsError(errors: Awaited<ReturnType<typeof errorsFor>>) {
  return errors.find((error) => error.property === 'questionIds');
}

function constraintKeys(error: ReturnType<typeof questionIdsError>) {
  return Object.keys(error?.constraints ?? {});
}

describe('CreateExamDto.questionIds', () => {
  it('accepts an array of UUIDs', async () => {
    await expect(errorsFor([UUID_A, UUID_B])).resolves.toHaveLength(0);
  });

  it('rejects a non-UUID id before it reaches Prisma (#237)', async () => {
    const error = questionIdsError(await errorsFor(['not-a-uuid']));
    expect(constraintKeys(error)).toContain('matches');
  });

  it('rejects a mixed array when any id is not a UUID', async () => {
    const error = questionIdsError(await errorsFor([UUID_A, 'not-a-uuid']));
    expect(error).toBeDefined();
  });

  it('keeps the min/max array bounds', async () => {
    const empty = questionIdsError(await errorsFor([]));
    expect(constraintKeys(empty)).toContain('arrayMinSize');

    const tooMany = questionIdsError(
      await errorsFor(Array.from({ length: 51 }, () => UUID_A)),
    );
    expect(constraintKeys(tooMany)).toContain('arrayMaxSize');
  });
});
