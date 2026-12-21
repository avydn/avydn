import type { AuthUser } from '../../../common/auth';
import type { StudyPlanItemInput } from '../domain/study-plan';
import type { CreateTaskRecordInput } from '../infrastructure/persistence/task.repository';
import { InMemoryStudyPlanRepository } from '../testing/in-memory-study-plan.repository';
import { InMemoryTaskRepository } from '../testing/in-memory-task.repository';
import {
  ApplyStudyPlanUseCase,
  DeleteStudyPlanUseCase,
  UpdateStudyPlanDraftUseCase,
} from './study-plan.use-cases';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const WEEK = '2026-12-12';

function studentAuth(id = STUDENT_ID): AuthUser {
  return { id, role: 'student', email: 'student@novis.app', status: 'active' };
}

function item(overrides: Partial<StudyPlanItemInput> = {}): StudyPlanItemInput {
  return {
    day: WEEK,
    subject: 'math',
    title: 'تمرین ریاضی',
    durationMinutes: 30,
    ...overrides,
  };
}

function taskInput(index = 0): CreateTaskRecordInput {
  return {
    id: `task-${index + 1}`,
    studentId: STUDENT_ID,
    createdByUserId: STUDENT_ID,
    title: 'تمرین ریاضی',
    description: null,
    subject: 'math',
    dueDate: new Date(`${WEEK}T00:00:00.000Z`),
    estimatedMinutes: 30,
    priority: 'normal',
    kind: 'study',
  };
}

function makeRepos() {
  const tasks = new InMemoryTaskRepository();
  const plans = new InMemoryStudyPlanRepository((input) => tasks.create(input));
  return { plans, tasks };
}

async function seedDraft(
  plans: InMemoryStudyPlanRepository,
  overrides: {
    title?: string;
    items?: StudyPlanItemInput[];
    weekStart?: string;
  } = {},
) {
  const items = overrides.items ?? [item()];
  return plans.createDraft({
    id: `plan-${Math.random().toString(36).slice(2)}`,
    studentId: STUDENT_ID,
    title: overrides.title ?? 'برنامه هفته',
    weekStart: overrides.weekStart ?? WEEK,
    origin: 'manual',
    rationale: null,
    modelMeta: null,
    items,
  });
}

describe('ApplyStudyPlanUseCase idempotency (#134)', () => {
  it('creates each task once when two applies race', async () => {
    const { plans, tasks } = makeRepos();
    const draft = await seedDraft(plans, {
      items: [item(), item({ title: 'تمرین دوم', durationMinutes: 45 })],
    });
    const useCase = new ApplyStudyPlanUseCase(plans);

    const [first, second] = await Promise.all([
      useCase.execute(studentAuth(), draft.id),
      useCase.execute(studentAuth(), draft.id),
    ]);

    expect(first.status).toBe('active');
    expect(second.status).toBe('active');
    expect(second.id).toBe(draft.id);
    expect(await tasks.list({ studentId: STUDENT_ID })).toHaveLength(
      draft.items.length,
    );
  });

  it('creates no new tasks when an active plan is applied again', async () => {
    const { plans, tasks } = makeRepos();
    const draft = await seedDraft(plans);
    const useCase = new ApplyStudyPlanUseCase(plans);

    const first = await useCase.execute(studentAuth(), draft.id);
    const second = await useCase.execute(studentAuth(), draft.id);

    expect(await tasks.list({ studentId: STUDENT_ID })).toHaveLength(1);
    expect(second.items[0]?.taskId).toBe(first.items[0]?.taskId);
  });

  it('still rejects an archived plan', async () => {
    const { plans } = makeRepos();
    const older = await seedDraft(plans, { title: 'برنامه قدیمی' });
    const newer = await seedDraft(plans, { title: 'برنامه جدید' });
    const useCase = new ApplyStudyPlanUseCase(plans);

    await useCase.execute(studentAuth(), older.id);
    await useCase.execute(studentAuth(), newer.id);
    expect((await plans.findByIdForStudent(older.id, STUDENT_ID))?.status).toBe(
      'archived',
    );

    await expect(
      useCase.execute(studentAuth(), older.id),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'برنامه بایگانی شده است.',
    });
  });

  it('rejects an archived plan at the repository claim instead of returning it', async () => {
    const { plans } = makeRepos();
    const older = await seedDraft(plans, { title: 'برنامه قدیمی' });
    const newer = await seedDraft(plans, { title: 'برنامه جدید' });

    await plans.apply(older.id, STUDENT_ID, [taskInput()]);
    await plans.apply(newer.id, STUDENT_ID, [taskInput()]);
    expect((await plans.findByIdForStudent(older.id, STUDENT_ID))?.status).toBe(
      'archived',
    );

    await expect(
      plans.apply(older.id, STUDENT_ID, [taskInput()]),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'برنامه بایگانی شده است.',
    });
  });

  it('edits a draft but never an active plan', async () => {
    const { plans } = makeRepos();
    const draft = await seedDraft(plans);
    const update = new UpdateStudyPlanDraftUseCase(plans);

    const edited = await update.execute(studentAuth(), draft.id, {
      title: 'عنوان ویرایش‌شده',
    });
    expect(edited.title).toBe('عنوان ویرایش‌شده');
    expect(edited.status).toBe('draft');

    await new ApplyStudyPlanUseCase(plans).execute(studentAuth(), draft.id);
    await expect(
      update.execute(studentAuth(), draft.id, { title: 'دوباره' }),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'فقط پیش‌نویس قابل ویرایش است.',
    });
  });

  it('deletes drafts and archived plans but never an active plan', async () => {
    const { plans } = makeRepos();
    const remove = new DeleteStudyPlanUseCase(plans);
    const draft = await seedDraft(plans);
    const applied = await seedDraft(plans);

    await remove.execute(studentAuth(), draft.id);
    expect(await plans.findByIdForStudent(draft.id, STUDENT_ID)).toBeNull();

    await new ApplyStudyPlanUseCase(plans).execute(studentAuth(), applied.id);
    await expect(
      remove.execute(studentAuth(), applied.id),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'برنامه فعال را نمی‌توان حذف کرد.',
    });
    expect(
      (await plans.findByIdForStudent(applied.id, STUDENT_ID))?.status,
    ).toBe('active');

    const newer = await seedDraft(plans, { title: 'برنامه جدید' });
    await new ApplyStudyPlanUseCase(plans).execute(studentAuth(), newer.id);
    expect(
      (await plans.findByIdForStudent(applied.id, STUDENT_ID))?.status,
    ).toBe('archived');
    await remove.execute(studentAuth(), applied.id);
    expect(await plans.findByIdForStudent(applied.id, STUDENT_ID)).toBeNull();
  });

  it('reports CONFLICT when the delete loses the race at the repository guard', async () => {
    class LosingDeleteRepository extends InMemoryStudyPlanRepository {
      override delete() {
        return Promise.resolve(false);
      }
    }
    const plans = new LosingDeleteRepository();
    const draft = await seedDraft(plans);

    await expect(
      new DeleteStudyPlanUseCase(plans).execute(studentAuth(), draft.id),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'برنامه فعال را نمی‌توان حذف کرد.',
    });
  });

  it('leaves the plan draft when task creation fails mid-apply', async () => {
    const tasks = new InMemoryTaskRepository();
    let calls = 0;
    const plans = new InMemoryStudyPlanRepository(async (input) => {
      calls += 1;
      if (calls === 2) throw new Error('db down');
      return tasks.create(input);
    });
    const draft = await seedDraft(plans, {
      items: [item(), item({ title: 'تمرین دوم' })],
    });
    const useCase = new ApplyStudyPlanUseCase(plans);

    await expect(useCase.execute(studentAuth(), draft.id)).rejects.toThrow(
      'db down',
    );

    const after = await plans.findByIdForStudent(draft.id, STUDENT_ID);
    expect(after?.status).toBe('draft');
    expect(after?.items.map((entry) => entry.taskId)).toEqual([null, null]);
  });
});
