import type { AuthUser, AuthUserRole } from '../../../common/auth';
import type { ProfileFacade } from '../../profile/application/profile.facade';
import { ConsumeExamQuotaUseCase } from './consume-exam-quota';
import { CreateExamUseCase } from './create-exam.use-case';
import { ExportExamPdfUseCase } from './export-exam-pdf.use-case';
import { GenerateExamUseCase } from './generate-exam.use-case';
import { UpdateExamUseCase } from './list-exams.use-case';
import { shouldShowAnswerKeyInPdf } from './resolve-exam-owner';
import {
  InMemoryExamQuotaRepository,
  InMemoryExamRepository,
  InMemoryQuestionBankRepository,
  makeQuestion,
} from '../testing/in-memory-exam.repository';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const PARENT_ID = '66666666-6666-6666-6666-666666666666';
const TEACHER_ID = '33333333-3333-3333-3333-333333333333';

function auth(id: string, role: AuthUserRole): AuthUser {
  return { id, role, email: `${role}@novis.app`, status: 'active' };
}

const studentAuth = () => auth(STUDENT_ID, 'student');
const parentAuth = () => auth(PARENT_ID, 'parent');
const teacherAuth = () => auth(TEACHER_ID, 'teacher');

function makeProfiles(roles: Record<string, AuthUserRole> = {}): ProfileFacade {
  return {
    requireLinkedChild: jest.fn(() => Promise.resolve({ id: STUDENT_ID })),
    userRole: jest.fn((userId: string) =>
      Promise.resolve(roles[userId] ?? null),
    ),
  } as unknown as ProfileFacade;
}

function seedPdfExam(options: {
  creatorUserId: string;
  ownerStudentId: string | null;
  includeAnswerKey: boolean;
}) {
  const bank = new InMemoryQuestionBankRepository();
  const exams = new InMemoryExamRepository(bank);
  const mc = makeQuestion({
    correctKey: 'b',
    visibility: 'catalog',
    ownerUserId: TEACHER_ID,
  });
  const essay = makeQuestion({
    type: 'essay',
    stem: 'سوال تشریحی نمونه',
    choices: null,
    correctKey: null,
    essayRubric: 'راهنمای نمره مخفی',
    visibility: 'catalog',
    ownerUserId: TEACHER_ID,
  });
  bank.seed(mc);
  bank.seed(essay);
  return {
    bank,
    exams,
    create: () =>
      exams.create({
        id: 'exam-pdf-1',
        creatorUserId: options.creatorUserId,
        ownerStudentId: options.ownerStudentId,
        title: 'آزمون PDF',
        grade: 9,
        subject: 'math',
        topic: null,
        difficulty: null,
        status: 'ready',
        includeAnswerKey: options.includeAnswerKey,
        access: 'owner',
        durationMinutes: 30,
        questions: [
          { id: 'eq1', questionId: mc.id, sortOrder: 1, points: 1 },
          { id: 'eq2', questionId: essay.id, sortOrder: 2, points: 1 },
        ],
      }),
  };
}

describe('shouldShowAnswerKeyInPdf decision (#54)', () => {
  it.each([
    // [requesterRole, creatorRole, includeAnswerKey, expected]
    ['student', 'student', true, false],
    ['student', 'student', false, false],
    ['parent', 'parent', true, false],
    ['student', 'parent', true, false],
    ['parent', 'student', true, false],
    ['teacher', 'teacher', true, true],
    ['teacher', 'teacher', false, true],
    ['teacher', 'student', false, true],
    ['platform_admin', 'student', false, true],
    ['student', 'teacher', true, true],
    ['student', 'school_admin', true, true],
    ['parent', 'platform_admin', true, true],
    ['student', 'teacher', false, false],
    ['student', null, true, false],
    ['parent', null, true, false],
  ] as Array<[AuthUserRole, AuthUserRole | null, boolean, boolean]>)(
    'requester=%s creator=%s flag=%s → %s',
    (requesterRole, creatorRole, includeAnswerKey, expected) => {
      expect(
        shouldShowAnswerKeyInPdf({
          requesterRole,
          creatorRole,
          includeAnswerKey,
        }),
      ).toBe(expected);
    },
  );
});

describe('ExportExamPdfUseCase answer key (#54)', () => {
  // pdfkit subset-font encodes text as glyph ids, so keyed/unkeyed output
  // cannot be text-searched; the keyed render carries extra text blocks and
  // is therefore strictly longer for otherwise identical input.
  async function render(options: {
    creatorUserId: string;
    ownerStudentId: string | null;
    includeAnswerKey: boolean;
    roles: Record<string, AuthUserRole>;
    requester: AuthUser;
  }): Promise<Buffer> {
    const seeded = seedPdfExam(options);
    const exam = await seeded.create();
    const useCase = new ExportExamPdfUseCase(
      seeded.exams,
      makeProfiles(options.roles),
    );
    return useCase.execute(options.requester, exam.id);
  }

  const baselines = () =>
    render({
      creatorUserId: STUDENT_ID,
      ownerStudentId: STUDENT_ID,
      includeAnswerKey: false,
      roles: { [STUDENT_ID]: 'student' },
      requester: studentAuth(),
    });

  it('produces a valid PDF without the key for a normal student exam', async () => {
    const pdf = await baselines();
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('ignores includeAnswerKey=true set by the non-staff student creator (legacy rows)', async () => {
    const attacked = await render({
      creatorUserId: STUDENT_ID,
      ownerStudentId: STUDENT_ID,
      includeAnswerKey: true,
      roles: { [STUDENT_ID]: 'student' },
      requester: studentAuth(),
    });
    expect(attacked.subarray(0, 4).toString()).toBe('%PDF');
    expect(attacked.length).toBe((await baselines()).length);
  });

  it('ignores includeAnswerKey=true set by a non-staff parent creator', async () => {
    const byParent = await render({
      creatorUserId: PARENT_ID,
      ownerStudentId: STUDENT_ID,
      includeAnswerKey: true,
      roles: { [PARENT_ID]: 'parent' },
      requester: parentAuth(),
    });
    const byChild = await render({
      creatorUserId: PARENT_ID,
      ownerStudentId: STUDENT_ID,
      includeAnswerKey: true,
      roles: { [PARENT_ID]: 'parent' },
      requester: studentAuth(),
    });
    const baseline = await baselines();
    expect(byParent.length).toBe(baseline.length);
    expect(byChild.length).toBe(baseline.length);
  });

  it('honors includeAnswerKey=true for a staff-created exam', async () => {
    const staffExam = await render({
      creatorUserId: TEACHER_ID,
      ownerStudentId: STUDENT_ID,
      includeAnswerKey: true,
      roles: { [TEACHER_ID]: 'teacher' },
      requester: studentAuth(),
    });
    expect(staffExam.length).toBeGreaterThan((await baselines()).length);
  });

  it('shows the key to staff requesters regardless of the flag', async () => {
    const staffView = await render({
      creatorUserId: TEACHER_ID,
      ownerStudentId: null,
      includeAnswerKey: false,
      roles: { [TEACHER_ID]: 'teacher' },
      requester: teacherAuth(),
    });
    expect(staffView.length).toBeGreaterThan((await baselines()).length);
  });

  it('fails closed when the creator role cannot be resolved', async () => {
    const unknown = await render({
      creatorUserId: TEACHER_ID,
      ownerStudentId: STUDENT_ID,
      includeAnswerKey: true,
      roles: {},
      requester: studentAuth(),
    });
    expect(unknown.length).toBe((await baselines()).length);
  });
});

describe('includeAnswerKey write guard (#54)', () => {
  let bank: InMemoryQuestionBankRepository;
  let exams: InMemoryExamRepository;
  let questionIds: string[];

  beforeEach(() => {
    bank = new InMemoryQuestionBankRepository();
    exams = new InMemoryExamRepository(bank);
    questionIds = [];
    for (let i = 0; i < 3; i += 1) {
      const item = makeQuestion({ stem: `سوال ${i + 1}` });
      bank.seed(item);
      questionIds.push(item.id);
    }
  });

  function quotaUseCase() {
    const billing = {
      getEntitlement: (userId: string) =>
        Promise.resolve({
          beneficiaryUserId: userId,
          planCode: 'free',
          status: 'free',
          startsAt: null,
          endsAt: null,
          dailyQuestionLimit: 10,
          provider: null,
          expiringSoon: false,
        }),
    };
    return new ConsumeExamQuotaUseCase(
      new InMemoryExamQuotaRepository(),
      billing as never,
    );
  }

  it('rejects includeAnswerKey=true from a student on create', async () => {
    const useCase = new CreateExamUseCase(
      exams,
      bank,
      makeProfiles(),
      quotaUseCase(),
    );
    await expect(
      useCase.execute(studentAuth(), {
        title: 'آزمون دانش‌آموز',
        grade: 9,
        subject: 'math',
        questionIds: [questionIds[0]],
        includeAnswerKey: true,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects includeAnswerKey=true from a parent on create', async () => {
    const useCase = new CreateExamUseCase(
      exams,
      bank,
      makeProfiles(),
      quotaUseCase(),
    );
    await expect(
      useCase.execute(parentAuth(), {
        title: 'آزمون ولی',
        grade: 9,
        subject: 'math',
        questionIds: [questionIds[0]],
        includeAnswerKey: true,
        studentId: STUDENT_ID,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('allows includeAnswerKey=true from staff on create and defaults it off for learners', async () => {
    const useCase = new CreateExamUseCase(
      exams,
      bank,
      makeProfiles(),
      quotaUseCase(),
    );
    const staffExam = await useCase.execute(teacherAuth(), {
      title: 'آزمون معلم',
      grade: 9,
      subject: 'math',
      questionIds: [questionIds[0]],
      includeAnswerKey: true,
    });
    expect(staffExam.includeAnswerKey).toBe(true);

    const learnerExam = await useCase.execute(studentAuth(), {
      title: 'آزمون دانش‌آموز',
      grade: 9,
      subject: 'math',
      questionIds: [questionIds[0]],
      includeAnswerKey: false,
    });
    expect(learnerExam.includeAnswerKey).toBe(false);
  });

  it('rejects includeAnswerKey=true from a student on generate', async () => {
    const useCase = new GenerateExamUseCase(
      exams,
      bank,
      makeProfiles(),
      quotaUseCase(),
    );
    await expect(
      useCase.execute(studentAuth(), {
        title: 'آزمون تولیدی',
        grade: 9,
        subject: 'math',
        count: 1,
        includeAnswerKey: true,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects enabling includeAnswerKey on update for non-staff creators only', async () => {
    const profiles = makeProfiles();
    const studentExam = await exams.create({
      id: 'exam-update-1',
      creatorUserId: STUDENT_ID,
      ownerStudentId: STUDENT_ID,
      title: 'آزمون دانش‌آموز',
      grade: 9,
      subject: 'math',
      topic: null,
      difficulty: null,
      status: 'ready',
      includeAnswerKey: false,
      access: 'owner',
      durationMinutes: 30,
      questions: [
        { id: 'eq1', questionId: questionIds[0], sortOrder: 1, points: 1 },
      ],
    });
    const update = new UpdateExamUseCase(exams, profiles);
    await expect(
      update.execute(studentAuth(), studentExam.id, {
        includeAnswerKey: true,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const cleared = await update.execute(studentAuth(), studentExam.id, {
      includeAnswerKey: false,
    });
    expect(cleared.includeAnswerKey).toBe(false);

    const staffExam = await exams.create({
      id: 'exam-update-2',
      creatorUserId: TEACHER_ID,
      ownerStudentId: null,
      title: 'آزمون معلم',
      grade: 9,
      subject: 'math',
      topic: null,
      difficulty: null,
      status: 'ready',
      includeAnswerKey: false,
      access: 'owner',
      durationMinutes: 30,
      questions: [
        { id: 'eq1', questionId: questionIds[0], sortOrder: 1, points: 1 },
      ],
    });
    const enabled = await update.execute(teacherAuth(), staffExam.id, {
      includeAnswerKey: true,
    });
    expect(enabled.includeAnswerKey).toBe(true);
  });
});
