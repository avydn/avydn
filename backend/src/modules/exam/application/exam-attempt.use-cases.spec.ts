import type { AuthUser } from '../../../common/auth';
import type { ProfileFacade } from '../../profile/application/profile.facade';
import { ExamDomainError } from '../domain/exam.errors';
import type { ExamRecord } from '../domain/exam';
import type {
  CreateAttemptInput,
  ExamAttemptRepository,
  SaveAnswersInput,
} from '../infrastructure/persistence/exam-attempt.repository';
import type { ExamRepository } from '../infrastructure/persistence/exam.repository';
import { InMemoryExamAttemptRepository } from '../testing/in-memory-exam-attempt.repository';
import {
  InMemoryExamRepository,
  InMemoryQuestionBankRepository,
  makeQuestion,
} from '../testing/in-memory-exam.repository';
import { GetExamAnalysisUseCase } from './get-exam-analysis.use-case';
import { GetExamResultUseCase } from './get-exam-result.use-case';
import { GetExamSignalsUseCase } from './get-exam-signals.use-case';
import { ListExamAttemptsUseCase } from './list-exam-attempts.use-case';
import { SaveAttemptAnswersUseCase } from './save-attempt-answers.use-case';
import {
  serializeAttemptView,
  serializeExamResult,
} from './serialize-exam-attempt';
import { StartExamAttemptUseCase } from './start-exam-attempt.use-case';
import { SubmitExamAttemptUseCase } from './submit-exam-attempt.use-case';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const OTHER_STUDENT = '22222222-2222-2222-2222-222222222222';
const TEACHER_ID = '33333333-3333-3333-3333-333333333333';

const student: AuthUser = {
  id: STUDENT_ID,
  role: 'student',
  email: 'student@novis.app',
  status: 'active',
};
const otherStudent: AuthUser = { ...student, id: OTHER_STUDENT };
const teacher: AuthUser = {
  id: TEACHER_ID,
  role: 'teacher',
  email: 'teacher@novis.app',
  status: 'active',
};

function makeProfiles(): ProfileFacade {
  return {
    studentSnapshot: jest.fn((id: string) =>
      Promise.resolve({
        id,
        fullName: 'آوا محمدی',
        grade: 9,
        track: null,
        subjects: ['math'],
        inviteCode: 'NOVIS-9A2K',
      }),
    ),
    requireLinkedChild: jest.fn(() => Promise.resolve({ id: STUDENT_ID })),
    studentSnapshots: jest.fn((ids: string[]) =>
      Promise.resolve(
        new Map(
          ids.map((id) => [
            id,
            {
              id,
              fullName: 'آوا محمدی',
              grade: 9,
              track: null,
              subjects: ['math'],
              inviteCode: 'NOVIS-9A2K',
            },
          ]),
        ),
      ),
    ),
  } as unknown as ProfileFacade;
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/** Parks the next autosave write so a test can let submit commit first (#115). */
class GatedAttemptRepository extends InMemoryExamAttemptRepository {
  private pending: {
    gate: ReturnType<typeof deferred>;
    reached: ReturnType<typeof deferred>;
  } | null = null;

  blockNextSave() {
    const entry = { gate: deferred(), reached: deferred() };
    this.pending = entry;
    return entry;
  }

  override async saveAnswers(input: SaveAnswersInput) {
    const entry = this.pending;
    this.pending = null;
    if (entry) {
      entry.reached.resolve();
      await entry.gate.promise;
    }
    return super.saveAnswers(input);
  }
}

/**
 * Mirrors the DB partial unique index (#240): when two starts race past the
 * pre-check, only the first insert commits and the loser gets CONFLICT.
 */
class RacingStartRepository extends InMemoryExamAttemptRepository {
  private readonly gate = deferred();
  private readonly bothReached = deferred();
  private waiting = 0;
  private inserted = false;

  override async create(input: CreateAttemptInput) {
    this.waiting += 1;
    if (this.waiting === 2) this.bothReached.resolve();
    await this.gate.promise;
    // The index decides at INSERT time: exactly one of the racing inserts wins.
    if (this.inserted) {
      throw new ExamDomainError(
        'CONFLICT',
        'یک تلاش ناتمام برای این آزمون وجود دارد.',
      );
    }
    this.inserted = true;
    return super.create(input);
  }

  waitForBothCreates(): Promise<void> {
    return this.bothReached.promise;
  }

  releaseCreates(): void {
    this.gate.resolve();
  }
}

describe('exam attempt use cases', () => {
  let bank: InMemoryQuestionBankRepository;
  let exams: ExamRepository;
  let attempts: ExamAttemptRepository;
  let profiles: ProfileFacade;
  let exam: ExamRecord;
  let start: StartExamAttemptUseCase;
  let save: SaveAttemptAnswersUseCase;
  let submit: SubmitExamAttemptUseCase;
  let signals: GetExamSignalsUseCase;

  beforeEach(async () => {
    bank = new InMemoryQuestionBankRepository();
    exams = new InMemoryExamRepository(bank);
    attempts = new InMemoryExamAttemptRepository();
    profiles = makeProfiles();
    const q1 = makeQuestion({ stem: 'سوال ۱', correctKey: 'a' });
    const q2 = makeQuestion({ stem: 'سوال ۲', correctKey: 'b' });
    bank.seed(q1);
    bank.seed(q2);
    exam = await exams.create({
      id: 'exam-1',
      creatorUserId: TEACHER_ID,
      ownerStudentId: null,
      title: 'آزمون ریاضی',
      grade: 9,
      subject: 'math',
      topic: null,
      difficulty: null,
      status: 'ready',
      includeAnswerKey: false,
      access: 'public',
      durationMinutes: 30,
      questions: [
        { id: 'eq1', questionId: q1.id, sortOrder: 1, points: 2 },
        { id: 'eq2', questionId: q2.id, sortOrder: 2, points: 3 },
      ],
    });
    start = new StartExamAttemptUseCase(exams, attempts, profiles);
    save = new SaveAttemptAnswersUseCase(exams, attempts);
    submit = new SubmitExamAttemptUseCase(exams, attempts);
    signals = new GetExamSignalsUseCase(exams, attempts, profiles);
  });

  it('starts once per student and returns the active attempt thereafter', async () => {
    const first = await start.execute(student, exam.id);
    expect(first.created).toBe(true);
    const second = await start.execute(student, exam.id);
    expect(second.created).toBe(false);
    expect(second.attempt.id).toBe(first.attempt.id);
    expect(second.attempt.maxScore).toBe(5);
    await expect(start.execute(teacher, exam.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('starts a fresh attempt once the previous one is submitted (#240)', async () => {
    const first = await start.execute(student, exam.id);
    await submit.execute(student, first.attempt.id);

    const second = await start.execute(student, exam.id);

    expect(second.created).toBe(true);
    expect(second.attempt.id).not.toBe(first.attempt.id);
  });

  it('reuses the winner when two starts race past the pre-check (#240)', async () => {
    const racing = new RacingStartRepository();
    const racingStart = new StartExamAttemptUseCase(exams, racing, profiles);

    const first = racingStart.execute(student, exam.id);
    const second = racingStart.execute(student, exam.id);
    // Both passed the pre-check with no active attempt and are parked at the
    // insert; releasing them makes one win and the other hit the unique index.
    await racing.waitForBothCreates();
    racing.releaseCreates();
    const results = await Promise.all([first, second]);

    expect(results.map((result) => result.created).sort()).toEqual([
      false,
      true,
    ]);
    expect(results[0].attempt.id).toBe(results[1].attempt.id);
    expect(await racing.listForExam(exam.id)).toHaveLength(1);
  });

  it('validates ownership, question membership and choices while saving', async () => {
    const { attempt } = await start.execute(student, exam.id);
    await expect(
      save.execute(otherStudent, attempt.id, [
        { examQuestionId: 'eq1', selectedKey: 'a' },
      ]),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      save.execute(student, attempt.id, [
        { examQuestionId: 'foreign', selectedKey: 'a' },
      ]),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(
      save.execute(student, attempt.id, [
        { examQuestionId: 'eq1', selectedKey: 'z' },
      ]),
    ).rejects.toMatchObject({ code: 'VALIDATION' });

    const saved = await save.execute(student, attempt.id, [
      { examQuestionId: 'eq1', selectedKey: 'a' },
      { examQuestionId: 'eq2', selectedKey: 'a' },
    ]);
    expect(saved.answersSavedAt).toEqual(expect.any(String));
  });

  it('grades once, stays idempotent and exposes the key only after submit', async () => {
    const { attempt } = await start.execute(student, exam.id);
    await save.execute(student, attempt.id, [
      { examQuestionId: 'eq1', selectedKey: 'a' },
      { examQuestionId: 'eq2', selectedKey: 'a' },
    ]);

    const before = serializeAttemptView(
      (await attempts.findById(attempt.id))!,
      exam,
    );
    expect(JSON.stringify(before)).not.toContain('correctKey');
    expect(JSON.stringify(before)).not.toContain('essayRubric');
    expect(before.questions[0]).not.toHaveProperty('correctKey');

    const submitted = await submit.execute(student, attempt.id);
    const first = serializeExamResult(submitted.attempt, submitted.exam);
    expect(first.score).toBe(2);
    expect(first.maxScore).toBe(5);
    expect(first.percent).toBe(40);
    expect(first.correctCount).toBe(1);
    expect(first.wrongCount).toBe(1);
    expect(first.questions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          examQuestionId: 'eq1',
          correctKey: 'a',
          isCorrect: true,
        }),
      ]),
    );

    const second = await submit.execute(student, attempt.id);
    expect(second.attempt.id).toBe(attempt.id);
    expect(second.attempt.score).toBe(2);
    await expect(
      new GetExamResultUseCase({
        execute: async () => ({
          attempt: (await attempts.findById(attempt.id))!,
          exam,
        }),
      } as never).execute(student, attempt.id),
    ).resolves.toBeDefined();
  });

  it('submits an attempt that has untouched questions, grading them blank (#109)', async () => {
    const { attempt } = await start.execute(student, exam.id);
    await save.execute(student, attempt.id, [
      { examQuestionId: 'eq1', selectedKey: 'a' },
    ]);

    const submitted = await submit.execute(student, attempt.id);
    expect(submitted.attempt).toMatchObject({
      status: 'submitted',
      score: 2,
      maxScore: 5,
      correctCount: 1,
      wrongCount: 0,
      blankCount: 1,
    });

    const stored = (await attempts.findById(attempt.id))!;
    expect(stored.answers).toHaveLength(2);
    expect(
      stored.answers?.find((answer) => answer.examQuestionId === 'eq1'),
    ).toMatchObject({
      selectedKey: 'a',
      isCorrect: true,
      awardedPoints: 2,
      grader: 'auto',
    });
    // The untouched question must be materialized as a blank answer row,
    // exactly like the Prisma repository does, instead of being skipped.
    expect(
      stored.answers?.find((answer) => answer.examQuestionId === 'eq2'),
    ).toMatchObject({
      selectedKey: null,
      essayText: null,
      isCorrect: false,
      awardedPoints: 0,
      grader: null,
    });
  });

  it('treats an empty autosave as a no-op and still submits a fresh attempt (#111)', async () => {
    const { attempt } = await start.execute(student, exam.id);
    const before = (await attempts.findById(attempt.id))!;

    const saved = await save.execute(student, attempt.id, []);
    expect(saved.answersSavedAt).toBe(before.updatedAt.toISOString());
    const after = (await attempts.findById(attempt.id))!;
    expect(after.updatedAt).toEqual(before.updatedAt);
    expect(after.answers).toEqual([]);

    // The empty PATCH used to 400 before submit; now it is a no-op and the
    // submit grades every untouched question blank (#109).
    const submitted = await submit.execute(student, attempt.id);
    expect(submitted.attempt).toMatchObject({
      status: 'submitted',
      score: 0,
      maxScore: 5,
      correctCount: 0,
      wrongCount: 0,
      blankCount: 2,
    });

    await expect(save.execute(student, attempt.id, [])).rejects.toMatchObject({
      code: 'ATTEMPT_SUBMITTED',
    });
  });

  it('reports analysis and participant lists only to the creator', async () => {
    const { attempt } = await start.execute(student, exam.id);
    await save.execute(student, attempt.id, [
      { examQuestionId: 'eq1', selectedKey: 'a' },
      { examQuestionId: 'eq2', selectedKey: 'a' },
    ]);
    await submit.execute(student, attempt.id);

    const analysis = await new GetExamAnalysisUseCase(exams, attempts).execute(
      teacher,
      exam.id,
    );
    expect(analysis.exam.attemptCount).toBe(1);
    expect(analysis.exam.averagePercent).toBe(40);
    expect(analysis.questions[0].misconception).toBeNull();
    await expect(
      new GetExamAnalysisUseCase(exams, attempts).execute(
        otherStudent,
        exam.id,
      ),
    ).rejects.toBeInstanceOf(ExamDomainError);

    const list = await new ListExamAttemptsUseCase(
      exams,
      attempts,
      profiles,
    ).execute(teacher, exam.id);
    expect(list.total).toBe(1);
    expect(list.items[0]).toMatchObject({
      attemptId: attempt.id,
      studentName: 'آوا محمدی',
      percent: 40,
    });
  });

  it('findByIds returns each found exam once, with questions, omitting unknown ids (#28)', async () => {
    const found = await exams.findByIds([exam.id, 'missing-exam', exam.id]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ id: exam.id, questionCount: 2 });
    expect(found[0]?.questions).toHaveLength(2);
    await expect(exams.findByIds([])).resolves.toEqual([]);
  });

  it('feeds additive exam signals without leaking answers', async () => {
    const { attempt } = await start.execute(student, exam.id);
    await save.execute(student, attempt.id, [
      { examQuestionId: 'eq1', selectedKey: 'a' },
      { examQuestionId: 'eq2', selectedKey: 'b' },
    ]);
    await submit.execute(student, attempt.id);

    const result = await signals.signals(STUDENT_ID);
    expect(result).toMatchObject({
      attempts: 1,
      averagePercent: 100,
      lastScore: 5,
    });
    expect(result.topicAccuracy[0]).toMatchObject({ correctRate: 100 });
    expect(await signals.nextExam(STUDENT_ID)).toBeNull();
    expect(await signals.lastScore(STUDENT_ID)).toEqual(
      expect.objectContaining({ examTitle: 'آزمون ریاضی', score: 5 }),
    );
    expect(attempt.id).toEqual(expect.any(String));
  });

  it('keeps submit grading when a late autosave retries with the same payload (#115)', async () => {
    const { attempt } = await start.execute(student, exam.id);
    const drafts = [
      { examQuestionId: 'eq1', selectedKey: 'a' },
      { examQuestionId: 'eq2', selectedKey: 'b' },
    ];
    await save.execute(student, attempt.id, drafts);
    await submit.execute(student, attempt.id);

    // The stale tab retries its autosave after the attempt was graded.
    await expect(
      attempts.saveAnswers({
        attemptId: attempt.id,
        answers: drafts,
        now: new Date(),
      }),
    ).rejects.toMatchObject({ code: 'ATTEMPT_SUBMITTED' });

    const stored = (await attempts.findById(attempt.id))!;
    expect(stored.status).toBe('submitted');
    expect(stored.score).toBe(5);
    expect(stored.answers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          examQuestionId: 'eq1',
          selectedKey: 'a',
          isCorrect: true,
          awardedPoints: 2,
          grader: 'auto',
        }),
        expect.objectContaining({
          examQuestionId: 'eq2',
          selectedKey: 'b',
          isCorrect: true,
          awardedPoints: 3,
          grader: 'auto',
        }),
      ]),
    );
  });

  describe('timed exams (#226)', () => {
    const FIXED_NOW = new Date('2026-12-09T10:00:00.000Z');
    const atMinutes = (minutes: number) =>
      new Date(FIXED_NOW.getTime() + minutes * 60_000);

    beforeEach(() => {
      jest.useFakeTimers({ now: FIXED_NOW });
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('rejects an autosave after the deadline and writes nothing', async () => {
      const { attempt } = await start.execute(student, exam.id);
      jest.setSystemTime(atMinutes(31));

      await expect(
        save.execute(student, attempt.id, [
          { examQuestionId: 'eq1', selectedKey: 'a' },
        ]),
      ).rejects.toMatchObject({ code: 'ATTEMPT_EXPIRED' });

      const stored = (await attempts.findById(attempt.id))!;
      expect(stored.answers).toEqual([]);
      expect(stored.updatedAt).toEqual(FIXED_NOW);
    });

    it('accepts an autosave inside the duration', async () => {
      const { attempt } = await start.execute(student, exam.id);
      jest.setSystemTime(atMinutes(29));

      const saved = await save.execute(student, attempt.id, [
        { examQuestionId: 'eq1', selectedKey: 'a' },
      ]);
      expect(saved.answersSavedAt).toBe(atMinutes(29).toISOString());
      const stored = (await attempts.findById(attempt.id))!;
      expect(stored.answers).toHaveLength(1);
      expect(stored.answers?.[0]).toMatchObject({
        examQuestionId: 'eq1',
        selectedKey: 'a',
      });
    });

    it('keeps untimed exams editable indefinitely', async () => {
      const untimedQuestion = makeQuestion({
        stem: 'سوال بدون زمان',
        correctKey: 'a',
      });
      bank.seed(untimedQuestion);
      const untimed = await exams.create({
        id: 'exam-untimed',
        creatorUserId: TEACHER_ID,
        ownerStudentId: null,
        title: 'آزمون بدون زمان',
        grade: 9,
        subject: 'math',
        topic: null,
        difficulty: null,
        status: 'ready',
        includeAnswerKey: false,
        access: 'public',
        durationMinutes: null,
        questions: [
          {
            id: 'ueq1',
            questionId: untimedQuestion.id,
            sortOrder: 1,
            points: 2,
          },
        ],
      });
      const { attempt } = await start.execute(student, untimed.id);
      jest.setSystemTime(atMinutes(10 * 60));

      const saved = await save.execute(student, attempt.id, [
        { examQuestionId: 'ueq1', selectedKey: 'a' },
      ]);
      expect(saved.answersSavedAt).toBe(atMinutes(10 * 60).toISOString());
    });

    it('still grades stored answers on a late submit and caps the duration', async () => {
      const { attempt } = await start.execute(student, exam.id);
      await save.execute(student, attempt.id, [
        { examQuestionId: 'eq1', selectedKey: 'a' },
      ]);
      jest.setSystemTime(atMinutes(45));

      const submitted = await submit.execute(student, attempt.id);
      expect(submitted.attempt).toMatchObject({
        status: 'submitted',
        score: 2,
        correctCount: 1,
      });
      // The deadline guards writes only; the recorded duration stays capped.
      expect(submitted.attempt.durationSeconds).toBe(30 * 60);
    });
  });

  it('serializes an in-flight autosave against submit and rejects the late write (#115)', async () => {
    const gated = new GatedAttemptRepository();
    const gatedStart = new StartExamAttemptUseCase(exams, gated, profiles);
    const gatedSave = new SaveAttemptAnswersUseCase(exams, gated);
    const gatedSubmit = new SubmitExamAttemptUseCase(exams, gated);
    const { attempt } = await gatedStart.execute(student, exam.id);
    const drafts = [{ examQuestionId: 'eq1', selectedKey: 'a' }];
    await gatedSave.execute(student, attempt.id, drafts);

    const blocked = gated.blockNextSave();
    const racing = gatedSave.execute(student, attempt.id, drafts).then(
      () => 'saved',
      (error: unknown) => error,
    );
    // The autosave passed the out-of-transaction status check and is parked
    // right before the write...
    await blocked.reached.promise;
    // ...submit commits first...
    await gatedSubmit.execute(student, attempt.id);
    blocked.gate.resolve();
    // ...and the late write must not resurrect drafts over the grades.
    expect(await racing).toMatchObject({ code: 'ATTEMPT_SUBMITTED' });

    const stored = (await gated.findById(attempt.id))!;
    expect(stored.status).toBe('submitted');
    expect(
      stored.answers?.find((answer) => answer.examQuestionId === 'eq1'),
    ).toMatchObject({
      selectedKey: 'a',
      isCorrect: true,
      awardedPoints: 2,
      grader: 'auto',
    });
  });
});
