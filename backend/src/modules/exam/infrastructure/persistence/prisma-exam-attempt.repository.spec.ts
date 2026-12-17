import { PrismaService } from '../../../../prisma/prisma.service';
import type { SubmitAttemptInput } from './exam-attempt.repository';
import { PrismaExamAttemptRepository } from './prisma-exam-attempt.repository';

const ATTEMPT_ID = '11111111-1111-1111-1111-111111111111';
const NOW = new Date('2026-12-18T10:00:00.000Z');
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `expect.stringMatching` is typed `any`; keep the lint surface clean. */
function anyUuid(): string {
  return expect.stringMatching(UUID_PATTERN) as string;
}

function answerRow(overrides: Record<string, unknown> = {}) {
  return {
    id: '22222222-2222-2222-2222-222222222222',
    attemptId: ATTEMPT_ID,
    examQuestionId: 'eq1',
    selectedKey: 'a',
    essayText: null,
    isCorrect: null,
    awardedPoints: null,
    grader: null,
    gradedAt: null,
    updatedAt: NOW,
    ...overrides,
  };
}

function attemptRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ATTEMPT_ID,
    examId: '33333333-3333-3333-3333-333333333333',
    studentId: '44444444-4444-4444-4444-444444444444',
    status: 'in_progress',
    startedAt: NOW,
    submittedAt: null,
    gradedAt: null,
    durationSeconds: null,
    score: null,
    maxScore: 5,
    correctCount: 0,
    wrongCount: 0,
    blankCount: 0,
    createdAt: NOW,
    updatedAt: NOW,
    answers: [answerRow()],
    ...overrides,
  };
}

function makeRepo(current: ReturnType<typeof attemptRow> = attemptRow()) {
  const upsert = jest.fn().mockResolvedValue({});
  const updateAnswer = jest.fn();
  const updateAttempt = jest.fn().mockResolvedValue(
    attemptRow({
      status: 'submitted',
      submittedAt: NOW,
      score: '2.00',
      correctCount: 1,
      blankCount: 1,
      answers: [answerRow({ isCorrect: true, awardedPoints: '2.00' })],
    }),
  );
  const tx = {
    examAttempt: {
      findUnique: jest.fn().mockResolvedValue(current),
      update: updateAttempt,
    },
    examAnswer: { upsert, update: updateAnswer },
  };
  const prisma = {
    $transaction: jest.fn((callback: (txArg: typeof tx) => Promise<unknown>) =>
      callback(tx),
    ),
  };
  const repo = new PrismaExamAttemptRepository(
    prisma as unknown as PrismaService,
  );
  return { repo, upsert, updateAnswer, updateAttempt };
}

function submitInput(): SubmitAttemptInput {
  return {
    attemptId: ATTEMPT_ID,
    now: NOW,
    durationSeconds: 42,
    score: 2,
    maxScore: 5,
    correctCount: 1,
    wrongCount: 0,
    blankCount: 1,
    answers: [
      {
        examQuestionId: 'eq1',
        isCorrect: true,
        awardedPoints: 2,
        grader: 'auto',
        essayPending: false,
      },
      {
        examQuestionId: 'eq2',
        isCorrect: false,
        awardedPoints: 0,
        grader: null,
        essayPending: false,
      },
    ],
  };
}

describe('PrismaExamAttemptRepository.submit (#109)', () => {
  it('upserts every graded answer so untouched questions get a blank row', async () => {
    const { repo, upsert, updateAnswer } = makeRepo();

    const result = await repo.submit(submitInput());

    expect(updateAnswer).not.toHaveBeenCalled();
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(upsert).toHaveBeenNthCalledWith(1, {
      where: {
        attemptId_examQuestionId: {
          attemptId: ATTEMPT_ID,
          examQuestionId: 'eq1',
        },
      },
      create: {
        id: anyUuid(),
        attemptId: ATTEMPT_ID,
        examQuestionId: 'eq1',
        selectedKey: null,
        essayText: null,
        isCorrect: true,
        awardedPoints: '2.00',
        grader: 'auto',
        gradedAt: NOW,
        updatedAt: NOW,
      },
      // Only grading fields: a saved selection must never be overwritten.
      update: {
        isCorrect: true,
        awardedPoints: '2.00',
        grader: 'auto',
        gradedAt: NOW,
        updatedAt: NOW,
      },
    });
    expect(upsert).toHaveBeenNthCalledWith(2, {
      where: {
        attemptId_examQuestionId: {
          attemptId: ATTEMPT_ID,
          examQuestionId: 'eq2',
        },
      },
      create: {
        id: anyUuid(),
        attemptId: ATTEMPT_ID,
        examQuestionId: 'eq2',
        selectedKey: null,
        essayText: null,
        isCorrect: false,
        awardedPoints: '0.00',
        grader: null,
        gradedAt: null,
        updatedAt: NOW,
      },
      update: {
        isCorrect: false,
        awardedPoints: '0.00',
        grader: null,
        gradedAt: null,
        updatedAt: NOW,
      },
    });
    expect(result.status).toBe('submitted');
    expect(result.blankCount).toBe(1);
  });

  it('returns an already submitted attempt unchanged without writing answers', async () => {
    const submitted = attemptRow({ status: 'submitted', submittedAt: NOW });
    const { repo, upsert, updateAttempt } = makeRepo(submitted);

    const result = await repo.submit(submitInput());

    expect(upsert).not.toHaveBeenCalled();
    expect(updateAttempt).not.toHaveBeenCalled();
    expect(result).toMatchObject({ id: ATTEMPT_ID, status: 'submitted' });
  });
});
