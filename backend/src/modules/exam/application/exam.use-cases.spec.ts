import type { AuthUser } from '../../../common/auth';
import type { ProfileFacade } from '../../profile/application/profile.facade';
import type { BillingEntitlement } from '../../billing/domain/billing.types';
import {
  FREE_PLAN_CODE,
  STUDENT_MONTHLY_PLAN_CODE,
} from '../../billing/domain/plans';
import { ConsumeExamQuotaUseCase } from '../application/consume-exam-quota';
import { CreateExamUseCase } from '../application/create-exam.use-case';
import { GenerateExamUseCase } from '../application/generate-exam.use-case';
import { tehranMonthKey } from '../domain/exam-quota';
import { ExamDomainError } from '../domain/exam.errors';
import {
  InMemoryExamQuotaRepository,
  InMemoryExamRepository,
  InMemoryQuestionBankRepository,
  makeQuestion,
} from '../testing/in-memory-exam.repository';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const TEACHER_ID = '33333333-3333-3333-3333-333333333333';

function studentAuth(): AuthUser {
  return {
    id: STUDENT_ID,
    role: 'student',
    email: 'student@novis.app',
    status: 'active',
  };
}

function teacherAuth(): AuthUser {
  return {
    id: TEACHER_ID,
    role: 'teacher',
    email: 'teacher@novis.app',
    status: 'active',
  };
}

function makeBilling(planCode: string) {
  return {
    getEntitlement: (userId: string): Promise<BillingEntitlement> =>
      Promise.resolve({
        beneficiaryUserId: userId,
        planCode,
        status: planCode === FREE_PLAN_CODE ? 'free' : 'active',
        startsAt: null,
        endsAt: null,
        dailyQuestionLimit: planCode === FREE_PLAN_CODE ? 10 : 50,
        provider: null,
        expiringSoon: false,
      }),
  };
}

function makeProfiles(): ProfileFacade {
  return {
    requireLinkedChild: jest.fn(),
  } as unknown as ProfileFacade;
}

describe('CreateExamUseCase quota', () => {
  let bank: InMemoryQuestionBankRepository;
  let exams: InMemoryExamRepository;
  let quotas: InMemoryExamQuotaRepository;
  let questions: string[];

  beforeEach(() => {
    bank = new InMemoryQuestionBankRepository();
    exams = new InMemoryExamRepository(bank);
    quotas = new InMemoryExamQuotaRepository();
    questions = [];
    for (let i = 0; i < 5; i += 1) {
      const item = makeQuestion({ stem: `سوال ${i + 1}` });
      bank.seed(item);
      questions.push(item.id);
    }
  });

  function createUseCase(planCode: string) {
    const billing = makeBilling(planCode);
    const quota = new ConsumeExamQuotaUseCase(quotas, billing as never);
    return new CreateExamUseCase(exams, bank, makeProfiles(), quota);
  }

  it('blocks a free student after 3 exams in the month', async () => {
    const useCase = createUseCase(FREE_PLAN_CODE);
    for (let i = 0; i < 3; i += 1) {
      await useCase.execute(studentAuth(), {
        title: `آزمون ${i + 1}`,
        grade: 9,
        subject: 'math',
        questionIds: [questions[0]],
      });
    }
    await expect(
      useCase.execute(studentAuth(), {
        title: 'آزمون ۴',
        grade: 9,
        subject: 'math',
        questionIds: [questions[0]],
      }),
    ).rejects.toMatchObject({ code: 'EXAM_QUOTA' });
  });

  it('allows teachers without quota', async () => {
    const useCase = createUseCase(FREE_PLAN_CODE);
    for (let i = 0; i < 5; i += 1) {
      const exam = await useCase.execute(teacherAuth(), {
        title: `آزمون معلم ${i + 1}`,
        grade: 9,
        subject: 'math',
        questionIds: [questions[i % questions.length]],
      });
      expect(exam.ownerStudentId).toBeNull();
    }
  });

  it('raises paid ceiling to 20', async () => {
    const useCase = createUseCase(STUDENT_MONTHLY_PLAN_CODE);
    for (let i = 0; i < 4; i += 1) {
      await useCase.execute(studentAuth(), {
        title: `آزمون پولی ${i + 1}`,
        grade: 9,
        subject: 'math',
        questionIds: [questions[0]],
      });
    }
    const list = await exams.list({ creatorUserId: STUDENT_ID });
    expect(list).toHaveLength(4);
  });

  it('never exceeds the monthly cap when creates race (#133)', async () => {
    const useCase = createUseCase(FREE_PLAN_CODE);
    const settled = await Promise.allSettled(
      Array.from({ length: 5 }, (_, index) =>
        useCase.execute(studentAuth(), {
          title: `آزمون هم‌زمان ${index + 1}`,
          grade: 9,
          subject: 'math',
          questionIds: [questions[0]],
        }),
      ),
    );

    const fulfilled = settled.filter((item) => item.status === 'fulfilled');
    const rejected = settled.filter((item) => item.status === 'rejected');
    expect(fulfilled).toHaveLength(3);
    expect(rejected).toHaveLength(2);
    for (const item of rejected) {
      expect(item.reason).toMatchObject({
        code: 'EXAM_QUOTA',
      });
    }
    expect(await exams.list({ creatorUserId: STUDENT_ID })).toHaveLength(3);
    expect((await quotas.get(STUDENT_ID, tehranMonthKey()))?.examsCreated).toBe(
      3,
    );
  });

  it('consumes exactly one unit when the exam is created (#133)', async () => {
    const useCase = createUseCase(FREE_PLAN_CODE);

    await useCase.execute(studentAuth(), {
      title: 'آزمون موفق',
      grade: 9,
      subject: 'math',
      questionIds: [questions[0]],
    });

    expect((await quotas.get(STUDENT_ID, tehranMonthKey()))?.examsCreated).toBe(
      1,
    );
  });

  it('refunds the quota when exam creation fails (#133)', async () => {
    const useCase = createUseCase(FREE_PLAN_CODE);
    jest.spyOn(exams, 'create').mockRejectedValueOnce(new Error('db down'));

    await expect(
      useCase.execute(studentAuth(), {
        title: 'آزمون ناموفق',
        grade: 9,
        subject: 'math',
        questionIds: [questions[0]],
      }),
    ).rejects.toThrow('db down');

    expect((await quotas.get(STUDENT_ID, tehranMonthKey()))?.examsCreated).toBe(
      0,
    );
  });
});

describe('ConsumeExamQuotaUseCase atomic claim (#133)', () => {
  function quotaUseCase(quotas: InMemoryExamQuotaRepository) {
    return new ConsumeExamQuotaUseCase(
      quotas,
      makeBilling(FREE_PLAN_CODE) as never,
    );
  }

  it('rejects EXAM_QUOTA at the cap without incrementing further', async () => {
    const quotas = new InMemoryExamQuotaRepository();
    const quota = quotaUseCase(quotas);
    for (let i = 0; i < 3; i += 1) {
      await quota.consume(studentAuth());
    }

    await expect(quota.consume(studentAuth())).rejects.toMatchObject({
      code: 'EXAM_QUOTA',
    });
    expect((await quotas.get(STUDENT_ID, tehranMonthKey()))?.examsCreated).toBe(
      3,
    );
  });

  it('lets parallel first claims on a new month succeed without a unique-constraint error', async () => {
    const quotas = new InMemoryExamQuotaRepository();
    const quota = quotaUseCase(quotas);

    const views = await Promise.all([
      quota.consume(studentAuth()),
      quota.consume(studentAuth()),
    ]);

    expect(views.map((view) => view.used).sort()).toEqual([1, 2]);
    expect((await quotas.get(STUDENT_ID, tehranMonthKey()))?.examsCreated).toBe(
      2,
    );
  });
});

describe('GenerateExamUseCase', () => {
  it('fails when bank has fewer questions than requested', async () => {
    const bank = new InMemoryQuestionBankRepository();
    const exams = new InMemoryExamRepository(bank);
    const quotas = new InMemoryExamQuotaRepository();
    bank.seed(makeQuestion());

    const quota = new ConsumeExamQuotaUseCase(
      quotas,
      makeBilling(FREE_PLAN_CODE) as never,
    );
    const useCase = new GenerateExamUseCase(exams, bank, makeProfiles(), quota);

    await expect(
      useCase.execute(studentAuth(), {
        title: 'آزمون بزرگ',
        grade: 9,
        subject: 'math',
        count: 5,
      }),
    ).rejects.toBeInstanceOf(ExamDomainError);
  });

  it('refunds the quota when generated exam creation fails (#133)', async () => {
    const bank = new InMemoryQuestionBankRepository();
    const exams = new InMemoryExamRepository(bank);
    const quotas = new InMemoryExamQuotaRepository();
    bank.seed(makeQuestion());
    jest.spyOn(exams, 'create').mockRejectedValueOnce(new Error('db down'));

    const quota = new ConsumeExamQuotaUseCase(
      quotas,
      makeBilling(FREE_PLAN_CODE) as never,
    );
    const useCase = new GenerateExamUseCase(exams, bank, makeProfiles(), quota);

    await expect(
      useCase.execute(studentAuth(), {
        title: 'آزمون تولیدی ناموفق',
        grade: 9,
        subject: 'math',
        count: 1,
      }),
    ).rejects.toThrow('db down');
    expect((await quotas.get(STUDENT_ID, tehranMonthKey()))?.examsCreated).toBe(
      0,
    );
  });
});
