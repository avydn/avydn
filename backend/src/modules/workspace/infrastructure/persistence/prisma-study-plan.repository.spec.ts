import { PrismaService } from '../../../../prisma/prisma.service';
import type { CreateTaskRecordInput } from './task.repository';
import { PrismaStudyPlanRepository } from './prisma-study-plan.repository';

const PLAN_ID = '11111111-1111-1111-1111-111111111111';
const STUDENT_ID = '22222222-2222-2222-2222-222222222222';
const WEEK = new Date('2026-12-12T00:00:00.000Z');

type PlanStatus = 'draft' | 'active' | 'archived';

type ItemRow = {
  id: string;
  planId: string;
  day: Date;
  subject: string;
  topic: string | null;
  title: string;
  durationMinutes: number;
  kind: 'study' | 'homework' | 'exam';
  taskId: string | null;
  sortOrder: number;
};

type PlanRow = {
  id: string;
  studentId: string;
  title: string;
  weekStart: Date;
  status: PlanStatus;
  origin: 'agent' | 'manual';
  rationale: string | null;
  modelMeta: unknown;
  createdAt: Date;
  updatedAt: Date;
  items: ItemRow[];
};

function makeItem(overrides: Partial<ItemRow> = {}): ItemRow {
  return {
    id: 'item-1',
    planId: PLAN_ID,
    day: WEEK,
    subject: 'math',
    topic: null,
    title: 'تمرین',
    durationMinutes: 30,
    kind: 'study',
    taskId: null,
    sortOrder: 0,
    ...overrides,
  };
}

function makePlan(overrides: Partial<PlanRow> = {}): PlanRow {
  return {
    id: PLAN_ID,
    studentId: STUDENT_ID,
    title: 'برنامه هفته',
    weekStart: WEEK,
    status: 'draft',
    origin: 'manual',
    rationale: null,
    modelMeta: null,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    updatedAt: new Date('2026-12-01T10:00:00.000Z'),
    items: [makeItem()],
    ...overrides,
  };
}

function makeTaskInput(index: number): CreateTaskRecordInput {
  return {
    id: `task-${index + 1}`,
    studentId: STUDENT_ID,
    createdByUserId: STUDENT_ID,
    title: `تمرین ${index + 1}`,
    description: null,
    subject: 'math',
    dueDate: WEEK,
    estimatedMinutes: 30,
    priority: 'normal',
    kind: 'study',
  };
}

type TxMock = {
  studyPlan: {
    findFirst: jest.Mock;
    updateMany: jest.Mock;
    update: jest.Mock;
    findUniqueOrThrow: jest.Mock;
  };
  studyPlanItem: {
    findMany: jest.Mock;
    update: jest.Mock;
  };
  task: { create: jest.Mock };
};

function makeRepo(
  options: {
    plan?: PlanRow | null;
    current?: PlanRow | null;
    claimCount?: number;
    items?: ItemRow[];
    taskError?: Error;
  } = {},
) {
  const plan = options.plan === undefined ? makePlan() : options.plan;
  const current =
    options.current === undefined
      ? makePlan({ status: 'active' })
      : options.current;
  const items = options.items ?? [makeItem()];
  const createTask = jest.fn((input: CreateTaskRecordInput) => {
    if (options.taskError) return Promise.reject(options.taskError);
    return Promise.resolve({ id: input.id });
  });
  const tx: TxMock = {
    studyPlan: {
      findFirst: jest
        .fn()
        .mockResolvedValueOnce(plan)
        .mockResolvedValueOnce(current),
      updateMany: jest
        .fn()
        .mockResolvedValueOnce({ count: options.claimCount ?? 1 })
        .mockResolvedValueOnce({ count: 1 }),
      update: jest
        .fn()
        .mockResolvedValue(makePlan({ status: 'active', items })),
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue(makePlan({ status: 'active', items })),
    },
    studyPlanItem: {
      findMany: jest.fn().mockResolvedValue(items),
      update: jest.fn().mockResolvedValue({}),
    },
    task: { create: createTask },
  };
  const prisma = {
    $transaction: jest.fn(
      (run: (client: TxMock) => Promise<unknown>): Promise<unknown> => run(tx),
    ),
  };
  const repo = new PrismaStudyPlanRepository(
    prisma as unknown as PrismaService,
  );
  return { repo, tx, prisma, createTask };
}

type DraftTxMock = {
  studyPlan: {
    updateMany: jest.Mock;
    update: jest.Mock;
    findUniqueOrThrow: jest.Mock;
  };
  studyPlanItem: { deleteMany: jest.Mock };
};

function makeDraftRepo(claimCount = 1) {
  const tx: DraftTxMock = {
    studyPlan: {
      updateMany: jest.fn().mockResolvedValue({ count: claimCount }),
      update: jest.fn().mockResolvedValue(makePlan()),
      findUniqueOrThrow: jest.fn().mockResolvedValue(makePlan()),
    },
    studyPlanItem: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
  };
  const prisma = {
    $transaction: jest.fn(
      (run: (client: DraftTxMock) => Promise<unknown>): Promise<unknown> =>
        run(tx),
    ),
    studyPlan: { deleteMany: jest.fn() },
  };
  const repo = new PrismaStudyPlanRepository(
    prisma as unknown as PrismaService,
  );
  return { repo, tx, prisma };
}

function draftItem() {
  return {
    day: '2026-12-12',
    subject: 'math',
    title: 'تمرین جدید',
    durationMinutes: 30,
  };
}

describe('PrismaStudyPlanRepository draft guard (#238)', () => {
  it('claims the draft before deleting and recreating items', async () => {
    const { repo, tx } = makeDraftRepo();

    await repo.updateDraft(PLAN_ID, {
      title: 'عنوان جدید',
      rationale: null,
      items: [draftItem()],
    });

    expect(tx.studyPlan.updateMany).toHaveBeenCalledWith({
      where: { id: PLAN_ID, status: 'draft' },
      data: { title: 'عنوان جدید' },
    });
    expect(
      tx.studyPlanItem.deleteMany.mock.invocationCallOrder[0],
    ).toBeGreaterThan(tx.studyPlan.updateMany.mock.invocationCallOrder[0]);
    expect(tx.studyPlan.update).toHaveBeenCalledTimes(1);
  });

  it('rejects with CONFLICT and leaves items untouched when the plan is no longer a draft', async () => {
    const { repo, tx } = makeDraftRepo(0);

    await expect(
      repo.updateDraft(PLAN_ID, { title: 'عنوان جدید', items: [draftItem()] }),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'فقط پیش‌نویس قابل ویرایش است.',
    });

    expect(tx.studyPlanItem.deleteMany).not.toHaveBeenCalled();
    expect(tx.studyPlan.update).not.toHaveBeenCalled();
  });

  it('deletes only non-active plans', async () => {
    const { repo, prisma } = makeDraftRepo();
    prisma.studyPlan.deleteMany.mockResolvedValue({ count: 1 });

    await expect(repo.delete(PLAN_ID)).resolves.toBe(true);

    expect(prisma.studyPlan.deleteMany).toHaveBeenCalledWith({
      where: { id: PLAN_ID, status: { not: 'active' } },
    });
  });

  it('returns false when the plan cannot be deleted', async () => {
    const { repo, prisma } = makeDraftRepo();
    prisma.studyPlan.deleteMany.mockResolvedValue({ count: 0 });

    await expect(repo.delete(PLAN_ID)).resolves.toBe(false);
  });

  it('rejects a save that races an apply claim instead of rewriting the active items', async () => {
    const state: { status: PlanStatus; title: string } = {
      status: 'draft',
      title: 'برنامه هفته',
    };
    let releaseTask!: () => void;
    const taskGate = new Promise<void>((resolve) => {
      releaseTask = resolve;
    });
    let signalTaskStarted!: () => void;
    const taskStarted = new Promise<void>((resolve) => {
      signalTaskStarted = resolve;
    });

    const makeTx = () => ({
      studyPlan: {
        findFirst: jest.fn(() =>
          Promise.resolve(
            makePlan({ status: state.status, title: state.title }),
          ),
        ),
        updateMany: jest.fn(
          (args: { data: { status?: PlanStatus; title?: string } }) => {
            if (args.data.status === 'active') {
              if (state.status !== 'draft') {
                return Promise.resolve({ count: 0 });
              }
              state.status = 'active';
              return Promise.resolve({ count: 1 });
            }
            if (args.data.title !== undefined) {
              if (state.status !== 'draft') {
                return Promise.resolve({ count: 0 });
              }
              state.title = args.data.title;
              return Promise.resolve({ count: 1 });
            }
            return Promise.resolve({ count: 0 });
          },
        ),
        update: jest.fn(() =>
          Promise.resolve(makePlan({ status: state.status })),
        ),
        findUniqueOrThrow: jest.fn(() =>
          Promise.resolve(makePlan({ status: state.status })),
        ),
      },
      studyPlanItem: {
        findMany: jest.fn(() => Promise.resolve([makeItem()])),
        update: jest.fn(() => Promise.resolve({})),
        deleteMany: jest.fn(() => Promise.resolve({ count: 1 })),
      },
      task: {
        create: jest.fn(async () => {
          signalTaskStarted();
          await taskGate;
          return { id: 'task-1' };
        }),
      },
    });

    const applyTx = makeTx();
    const saveTx = makeTx();
    let transaction = 0;
    const prisma = {
      $transaction: jest.fn(
        (run: (client: ReturnType<typeof makeTx>) => Promise<unknown>) => {
          transaction += 1;
          return run(transaction === 1 ? applyTx : saveTx);
        },
      ),
    };
    const repo = new PrismaStudyPlanRepository(
      prisma as unknown as PrismaService,
    );

    const applying = repo.apply(PLAN_ID, STUDENT_ID, [makeTaskInput(0)]);
    await taskStarted;
    expect(state.status).toBe('active');

    await expect(
      repo.updateDraft(PLAN_ID, {
        title: 'ویرایش دیرهنگام',
        items: [draftItem()],
      }),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'فقط پیش‌نویس قابل ویرایش است.',
    });

    expect(saveTx.studyPlanItem.deleteMany).not.toHaveBeenCalled();
    expect(saveTx.studyPlan.update).not.toHaveBeenCalled();

    releaseTask();
    await applying;
  });
});

describe('PrismaStudyPlanRepository apply claim (#134)', () => {
  it('claims the draft with a conditional update before creating tasks', async () => {
    const { repo, tx, prisma, createTask } = makeRepo();

    const result = await repo.apply(PLAN_ID, STUDENT_ID, [makeTaskInput(0)]);

    expect(result.status).toBe('active');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.studyPlan.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: PLAN_ID, studentId: STUDENT_ID, status: 'draft' },
      data: { status: 'active' },
    });
    expect(createTask).toHaveBeenCalledTimes(1);
    expect(createTask.mock.invocationCallOrder[0]).toBeGreaterThan(
      tx.studyPlan.updateMany.mock.invocationCallOrder[0],
    );
  });

  it('returns the current active plan and creates nothing when the claim is lost', async () => {
    const active = makePlan({
      status: 'active',
      items: [makeItem({ taskId: 'task-existing' })],
    });
    const { repo, tx, createTask } = makeRepo({
      claimCount: 0,
      current: active,
    });

    const result = await repo.apply(PLAN_ID, STUDENT_ID, [makeTaskInput(0)]);

    expect(result.status).toBe('active');
    expect(result.items[0]?.taskId).toBe('task-existing');
    expect(createTask).not.toHaveBeenCalled();
    expect(tx.studyPlanItem.findMany).not.toHaveBeenCalled();
    expect(tx.studyPlanItem.update).not.toHaveBeenCalled();
    expect(tx.studyPlan.update).not.toHaveBeenCalled();
    expect(tx.studyPlan.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it('rejects instead of returning an archived plan when the claim is lost', async () => {
    const archived = makePlan({ status: 'archived' });
    const { repo, createTask } = makeRepo({
      claimCount: 0,
      current: archived,
    });

    await expect(
      repo.apply(PLAN_ID, STUDENT_ID, [makeTaskInput(0)]),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'برنامه بایگانی شده است.',
    });
    expect(createTask).not.toHaveBeenCalled();
  });

  it('creates one task per item and links each item to its task', async () => {
    const items = [
      makeItem({ id: 'item-1', sortOrder: 0 }),
      makeItem({ id: 'item-2', sortOrder: 1 }),
    ];
    const { repo, tx, createTask } = makeRepo({ items });
    const tasks = [makeTaskInput(0), makeTaskInput(1)];

    await repo.apply(PLAN_ID, STUDENT_ID, tasks);

    expect(createTask).toHaveBeenCalledTimes(2);
    expect(createTask).toHaveBeenNthCalledWith(1, { data: tasks[0] });
    expect(createTask).toHaveBeenNthCalledWith(2, { data: tasks[1] });
    expect(tx.studyPlanItem.update).toHaveBeenNthCalledWith(1, {
      where: { id: 'item-1' },
      data: { taskId: tasks[0].id },
    });
    expect(tx.studyPlanItem.update).toHaveBeenNthCalledWith(2, {
      where: { id: 'item-2' },
      data: { taskId: tasks[1].id },
    });
  });

  it('archives another active plan of the same week after claiming', async () => {
    const { repo, tx } = makeRepo();

    await repo.apply(PLAN_ID, STUDENT_ID, [makeTaskInput(0)]);

    expect(tx.studyPlan.updateMany).toHaveBeenNthCalledWith(2, {
      where: {
        studentId: STUDENT_ID,
        weekStart: WEEK,
        status: 'active',
        id: { not: PLAN_ID },
      },
      data: { status: 'archived' },
    });
  });

  it('rejects without claiming when the plan is not owned by the student', async () => {
    const { repo, tx } = makeRepo({ plan: null });

    await expect(
      repo.apply(PLAN_ID, STUDENT_ID, [makeTaskInput(0)]),
    ).rejects.toThrow('plan not found');

    expect(tx.studyPlan.updateMany).not.toHaveBeenCalled();
    expect(tx.task.create).not.toHaveBeenCalled();
  });

  it('propagates a task failure so the transaction rolls back', async () => {
    const { repo, tx } = makeRepo({
      items: [makeItem({ id: 'item-1' }), makeItem({ id: 'item-2' })],
      taskError: new Error('db down'),
    });

    await expect(
      repo.apply(PLAN_ID, STUDENT_ID, [makeTaskInput(0), makeTaskInput(1)]),
    ).rejects.toThrow('db down');

    expect(tx.studyPlan.update).not.toHaveBeenCalled();
    expect(tx.studyPlan.findUniqueOrThrow).not.toHaveBeenCalled();
  });
});
