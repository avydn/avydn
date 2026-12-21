import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import { PrismaService } from '../../../../prisma/prisma.service';
import type { ExamAnswerRecord } from '../../domain/attempt';
import { gradeAttempt, type ScoringQuestion } from '../../domain/scoring';
import type {
  CreateAttemptInput,
  SaveAnswersInput,
  SubmitAttemptInput,
} from './exam-attempt.repository';
import { PrismaExamAttemptRepository } from './prisma-exam-attempt.repository';

const ATTEMPT_ID = '11111111-1111-1111-1111-111111111111';
const EXAM_ID = '33333333-3333-3333-3333-333333333333';
const STUDENT_ID = '44444444-4444-4444-4444-444444444444';
const NOW = new Date('2026-12-18T10:00:00.000Z');
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `expect.stringMatching` is typed `any`; keep the lint surface clean. */
function anyUuid(): string {
  return expect.stringMatching(UUID_PATTERN) as string;
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const QUESTIONS: ScoringQuestion[] = [
  {
    examQuestionId: 'eq1',
    sortOrder: 1,
    type: 'multiple_choice',
    points: 2,
    topic: 'topic',
    correctKey: 'a',
    choices: [
      { key: 'a', text: 'الف' },
      { key: 'b', text: 'ب' },
    ],
  },
  {
    examQuestionId: 'eq2',
    sortOrder: 2,
    type: 'multiple_choice',
    points: 3,
    topic: 'topic',
    correctKey: 'b',
    choices: [
      { key: 'a', text: 'الف' },
      { key: 'b', text: 'ب' },
    ],
  },
];

/** Uses the real domain grader so assertions describe stored grades. */
function gradeFrom(answers: ExamAnswerRecord[]) {
  return gradeAttempt(
    QUESTIONS,
    answers.map((answer) => ({
      examQuestionId: answer.examQuestionId,
      selectedKey: answer.selectedKey,
      essayText: answer.essayText,
    })),
  );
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

type RepoOptions = {
  /** Row returned by `examAttempt.findUnique`; null models a vanished attempt. */
  attempt?: ReturnType<typeof attemptRow> | null;
  /** Result of the conditional `examAttempt.updateMany` claim/guard. */
  claimCount?: number;
  /** Rows returned by the in-transaction `examAnswer.findMany`. */
  answers?: ReturnType<typeof answerRow>[];
  /**
   * Runs inside the claim before it resolves, so a test can commit an autosave
   * while submit is parked on the attempt-row lock (#227).
   */
  onClaim?: () => Promise<void>;
};

function makeRepo(options: RepoOptions = {}) {
  const attempt =
    options.attempt === undefined ? attemptRow() : options.attempt;
  const answerRows = options.answers ?? attempt?.answers ?? [];
  const upsert = jest.fn().mockResolvedValue({});
  const updateManyAttempt = jest.fn(() => {
    const count = options.claimCount ?? 1;
    if (!options.onClaim) return Promise.resolve({ count });
    return options.onClaim().then(() => ({ count }));
  });
  const findUniqueAttempt = jest.fn().mockResolvedValue(attempt);
  const findManyAnswers = jest.fn(() =>
    Promise.resolve(answerRows.map((row) => ({ ...row }))),
  );
  const updateAttempt = jest.fn().mockResolvedValue(attempt);
  const tx = {
    examAttempt: {
      findUnique: findUniqueAttempt,
      updateMany: updateManyAttempt,
      update: updateAttempt,
    },
    examAnswer: { upsert, findMany: findManyAnswers },
  };
  const prisma = {
    // `findById` reads outside the transaction when the guard rejects.
    examAttempt: { findUnique: findUniqueAttempt },
    $transaction: jest.fn((callback: (txArg: typeof tx) => Promise<unknown>) =>
      callback(tx),
    ),
  };
  const repo = new PrismaExamAttemptRepository(
    prisma as unknown as PrismaService,
  );
  return {
    repo,
    upsert,
    updateManyAttempt,
    findUniqueAttempt,
    findManyAnswers,
    updateAttempt,
    answerRows,
  };
}

function submitInput(
  grade: SubmitAttemptInput['grade'] = gradeFrom,
): SubmitAttemptInput {
  return {
    attemptId: ATTEMPT_ID,
    now: NOW,
    durationSeconds: 42,
    grade,
  };
}

function saveInput(): SaveAnswersInput {
  return {
    attemptId: ATTEMPT_ID,
    now: NOW,
    answers: [{ examQuestionId: 'eq1', selectedKey: ' a ', essayText: '  ' }],
  };
}

describe('PrismaExamAttemptRepository.submit (#109, #115, #227)', () => {
  it('claims the attempt first, then reads and grades the saved answers in one transaction', async () => {
    const submitted = attemptRow({
      status: 'submitted',
      submittedAt: NOW,
      score: '5.00',
      correctCount: 2,
      answers: [
        answerRow({
          examQuestionId: 'eq1',
          selectedKey: 'a',
          isCorrect: true,
          awardedPoints: '2.00',
        }),
        answerRow({
          id: '55555555-5555-5555-5555-555555555555',
          examQuestionId: 'eq2',
          selectedKey: 'b',
          isCorrect: true,
          awardedPoints: '3.00',
        }),
      ],
    });
    const { repo, upsert, updateManyAttempt, findManyAnswers, updateAttempt } =
      makeRepo({
        attempt: submitted,
        answers: [
          answerRow({ examQuestionId: 'eq1', selectedKey: 'a' }),
          answerRow({
            id: '55555555-5555-5555-5555-555555555555',
            examQuestionId: 'eq2',
            selectedKey: 'b',
          }),
        ],
      });

    const result = await repo.submit(submitInput());

    // The claim is the attempt-row lock every writer takes first (#115).
    expect(updateManyAttempt).toHaveBeenCalledWith({
      where: { id: ATTEMPT_ID, status: 'in_progress' },
      data: {
        status: 'submitted',
        submittedAt: NOW,
        durationSeconds: 42,
        updatedAt: NOW,
      },
    });
    // The answers are read after the claim, never from a pre-claim snapshot.
    expect(findManyAnswers).toHaveBeenCalledWith({
      where: { attemptId: ATTEMPT_ID },
    });
    expect(updateManyAttempt.mock.invocationCallOrder[0]).toBeLessThan(
      findManyAnswers.mock.invocationCallOrder[0],
    );
    expect(updateAttempt).toHaveBeenCalledWith({
      where: { id: ATTEMPT_ID },
      data: {
        score: '5.00',
        maxScore: 5,
        correctCount: 2,
        wrongCount: 0,
        blankCount: 0,
        updatedAt: NOW,
      },
    });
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
        isCorrect: true,
        awardedPoints: '3.00',
        grader: 'auto',
        gradedAt: NOW,
        updatedAt: NOW,
      },
      update: {
        isCorrect: true,
        awardedPoints: '3.00',
        grader: 'auto',
        gradedAt: NOW,
        updatedAt: NOW,
      },
    });
    expect(result.status).toBe('submitted');
  });

  it('grades an autosave that commits before the claim succeeds (#227)', async () => {
    const gate = deferred();
    const claimReached = deferred();
    const grade = jest.fn(gradeFrom);
    const { repo, upsert, answerRows } = makeRepo({
      attempt: attemptRow({ status: 'submitted', submittedAt: NOW }),
      answers: [answerRow({ examQuestionId: 'eq1', selectedKey: 'a' })],
      onClaim: () => {
        claimReached.resolve();
        return gate.promise;
      },
    });

    const pending = repo.submit(submitInput(grade));
    // Submit is parked on the attempt-row lock...
    await claimReached.promise;
    // ...while the autosave commits a changed answer...
    answerRows[0] = answerRow({ examQuestionId: 'eq1', selectedKey: 'b' });
    gate.resolve();
    await pending;

    // ...so the grade is computed from the persisted 'b' (wrong), not the
    // earlier 'a' snapshot (which would have been correct).
    expect(grade).toHaveBeenCalledWith([
      expect.objectContaining({ examQuestionId: 'eq1', selectedKey: 'b' }),
    ]);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: {
          isCorrect: false,
          awardedPoints: '0.00',
          grader: 'auto',
          gradedAt: NOW,
          updatedAt: NOW,
        },
      }),
    );
  });

  it('returns an already submitted attempt unchanged without reading or grading answers', async () => {
    const submitted = attemptRow({ status: 'submitted', submittedAt: NOW });
    const grade = jest.fn(gradeFrom);
    const { repo, upsert, updateManyAttempt, findManyAnswers, updateAttempt } =
      makeRepo({ attempt: submitted, claimCount: 0 });

    const result = await repo.submit(submitInput(grade));

    expect(updateManyAttempt).toHaveBeenCalledTimes(1);
    expect(findManyAnswers).not.toHaveBeenCalled();
    expect(grade).not.toHaveBeenCalled();
    expect(updateAttempt).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
    expect(result).toMatchObject({ id: ATTEMPT_ID, status: 'submitted' });
  });

  it('reports NOT_FOUND when the attempt vanished before the claim', async () => {
    const { repo } = makeRepo({ attempt: null, claimCount: 0 });

    await expect(repo.submit(submitInput())).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});

describe('PrismaExamAttemptRepository.saveAnswers (#115)', () => {
  it('guards on the attempt status inside the transaction before writing drafts', async () => {
    const saved = attemptRow({
      updatedAt: NOW,
      answers: [answerRow({ selectedKey: 'a', essayText: null })],
    });
    const { repo, upsert, updateManyAttempt } = makeRepo({ attempt: saved });

    const result = await repo.saveAnswers(saveInput());

    // The conditional update is both the status guard and the attempt-row lock.
    expect(updateManyAttempt).toHaveBeenCalledWith({
      where: { id: ATTEMPT_ID, status: 'in_progress' },
      data: { updatedAt: NOW },
    });
    expect(updateManyAttempt.mock.invocationCallOrder[0]).toBeLessThan(
      upsert.mock.invocationCallOrder[0],
    );
    expect(upsert).toHaveBeenCalledWith({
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
        selectedKey: 'a',
        essayText: null,
        updatedAt: NOW,
      },
      // Draft fields only: grading written by submit is never cleared.
      update: { selectedKey: 'a', essayText: null, updatedAt: NOW },
    });
    expect(result.id).toBe(ATTEMPT_ID);
  });

  it('rejects a late autosave with ATTEMPT_SUBMITTED and keeps graded answers', async () => {
    const graded = answerRow({
      selectedKey: 'a',
      isCorrect: true,
      awardedPoints: '2.00',
      grader: 'auto',
      gradedAt: NOW,
    });
    const submitted = attemptRow({
      status: 'submitted',
      submittedAt: NOW,
      score: '2.00',
      answers: [graded],
    });
    const { repo, upsert, updateManyAttempt } = makeRepo({
      attempt: submitted,
      claimCount: 0,
    });

    await expect(repo.saveAnswers(saveInput())).rejects.toMatchObject({
      code: 'ATTEMPT_SUBMITTED',
    });

    expect(updateManyAttempt).toHaveBeenCalledTimes(1);
    expect(upsert).not.toHaveBeenCalled();
    // The fake state is untouched: the graded row still carries its grade.
    expect(submitted.answers[0]).toMatchObject({
      isCorrect: true,
      awardedPoints: '2.00',
      grader: 'auto',
      gradedAt: NOW,
    });
  });

  it('reports NOT_FOUND when the attempt no longer exists', async () => {
    const { repo, upsert } = makeRepo({ attempt: null, claimCount: 0 });

    await expect(repo.saveAnswers(saveInput())).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe('PrismaExamAttemptRepository.create (#240)', () => {
  function createInput(): CreateAttemptInput {
    return {
      id: ATTEMPT_ID,
      examId: EXAM_ID,
      studentId: STUDENT_ID,
      startedAt: NOW,
      maxScore: 5,
    };
  }

  it('maps the active-attempt unique violation to CONFLICT so the start can reuse the winner', async () => {
    // The partial unique index (exam_id, student_id) WHERE status='in_progress'
    // rejects a concurrent insert; Prisma reports it as P2002.
    const create = jest.fn().mockRejectedValue(
      new PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: 'exam_attempts_active_unique' },
      }),
    );
    const repo = new PrismaExamAttemptRepository({
      examAttempt: { create },
    } as unknown as PrismaService);

    await expect(repo.create(createInput())).rejects.toMatchObject({
      code: 'CONFLICT',
      name: 'ExamDomainError',
    });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('rethrows errors that are not a unique violation', async () => {
    const create = jest.fn().mockRejectedValue(new Error('connection lost'));
    const repo = new PrismaExamAttemptRepository({
      examAttempt: { create },
    } as unknown as PrismaService);

    await expect(repo.create(createInput())).rejects.toThrow('connection lost');
  });
});
