import type { AuthUser } from '../../../common/auth';
import { ExamDomainError } from '../domain/exam.errors';
import {
  CreateQuestionUseCase,
  DeleteQuestionUseCase,
  GetQuestionUseCase,
  UpdateQuestionUseCase,
} from './manage-question-bank.use-case';
import { ListQuestionBankUseCase } from './list-question-bank.use-case';
import {
  InMemoryQuestionBankRepository,
  makeQuestion,
} from '../testing/in-memory-exam.repository';

const TEACHER_ID = '33333333-3333-3333-3333-333333333333';
const OTHER_ID = '44444444-4444-4444-4444-444444444444';
const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const ADMIN_ID = '55555555-5555-5555-5555-555555555555';

function auth(id: string, role: AuthUser['role']): AuthUser {
  return { id, role, email: `${role}@novis.app`, status: 'active' };
}

const teacher = () => auth(TEACHER_ID, 'teacher');
const otherTeacher = () => auth(OTHER_ID, 'teacher');
const student = () => auth(STUDENT_ID, 'student');
const admin = () => auth(ADMIN_ID, 'school_admin');

const mcInput = {
  type: 'multiple_choice',
  difficulty: 'medium',
  grade: 9,
  subject: 'math',
  topic: 'معادله درجه دو',
  stem: 'جواب معادلهٔ x=۲ چیست؟',
  choices: [
    { key: 'a', text: '۲' },
    { key: 'b', text: '۴' },
  ],
  correctKey: 'a',
};

describe('question bank management', () => {
  let bank: InMemoryQuestionBankRepository;
  let create: CreateQuestionUseCase;
  let update: UpdateQuestionUseCase;
  let remove: DeleteQuestionUseCase;
  let get: GetQuestionUseCase;
  let list: ListQuestionBankUseCase;

  beforeEach(() => {
    bank = new InMemoryQuestionBankRepository();
    create = new CreateQuestionUseCase(bank);
    update = new UpdateQuestionUseCase(bank);
    remove = new DeleteQuestionUseCase(bank);
    get = new GetQuestionUseCase(bank);
    list = new ListQuestionBankUseCase(bank);
  });

  it('lets a teacher create a private question by default', async () => {
    const item = await create.execute(teacher(), mcInput);
    expect(item.visibility).toBe('private');
    expect(item.ownerUserId).toBe(TEACHER_ID);
  });

  it('forbids students from creating questions', async () => {
    await expect(create.execute(student(), mcInput)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('forbids teachers from publishing to the official catalog', async () => {
    await expect(
      create.execute(teacher(), { ...mcInput, visibility: 'catalog' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('hides private questions from other teachers and students', async () => {
    const item = await create.execute(teacher(), mcInput);
    await expect(get.execute(otherTeacher(), item.id)).rejects.toBeInstanceOf(
      ExamDomainError,
    );
    await expect(get.execute(student(), item.id)).rejects.toBeInstanceOf(
      ExamDomainError,
    );

    const listed = await list.execute(otherTeacher(), {});
    expect(listed.items.map((row) => row.id)).not.toContain(item.id);
  });

  it('lets other teachers see shared questions but not edit them', async () => {
    const item = await create.execute(teacher(), {
      ...mcInput,
      visibility: 'shared',
    });
    const viewed = await get.execute(otherTeacher(), item.id);
    expect(viewed.id).toBe(item.id);
    await expect(
      update.execute(otherTeacher(), item.id, {
        stem: 'صورت عوض‌شده برای تست',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('does not show shared teacher questions to students', async () => {
    const item = await create.execute(teacher(), {
      ...mcInput,
      visibility: 'shared',
    });
    const studentList = await list.execute(student(), {});
    expect(studentList.items.map((row) => row.id)).not.toContain(item.id);
  });

  it('lets school admins edit catalog questions', async () => {
    const catalog = makeQuestion({ visibility: 'catalog', ownerUserId: null });
    bank.seed(catalog);
    const updated = await update.execute(admin(), catalog.id, {
      stem: 'صورت اصلاح‌شده بانک رسمی',
    });
    expect(updated.stem).toContain('اصلاح‌شده');
    expect(updated.ownerUserId).toBeNull();
  });

  it('keeps the creator on official catalog questions', async () => {
    const item = await create.execute(admin(), {
      ...mcInput,
      visibility: 'catalog',
    });
    expect(item.visibility).toBe('catalog');
    expect(item.ownerUserId).toBe(ADMIN_ID);
    const mine = await list.execute(admin(), { scope: 'mine' });
    expect(mine.items.map((row) => row.id)).toContain(item.id);
  });

  it('forbids school admins from demoting catalog questions', async () => {
    const catalog = makeQuestion({ visibility: 'catalog', ownerUserId: null });
    bank.seed(catalog);
    await expect(
      update.execute(admin(), catalog.id, { visibility: 'private' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('blocks deleting a question used in an exam', async () => {
    const item = await create.execute(teacher(), mcInput);
    bank.setExamLinks(item.id, 1);
    await expect(remove.execute(teacher(), item.id)).rejects.toMatchObject({
      code: 'VALIDATION',
    });
  });
});
