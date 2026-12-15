import type { AuthUser, AuthUserRole } from '../../common/auth';
import type { ProfileFacade } from '../profile/application/profile.facade';
import type { ExamRecord } from './domain/exam';
import { GetExamUseCase } from './application/list-exams.use-case';
import { serializeExam } from './exam.controller';
import { serializeQuestion } from './question-bank.controller';
import {
  InMemoryExamRepository,
  InMemoryQuestionBankRepository,
  makeQuestion,
} from './testing/in-memory-exam.repository';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const PARENT_ID = '66666666-6666-6666-6666-666666666666';
const TEACHER_ID = '33333333-3333-3333-3333-333333333333';
const ADMIN_ID = '55555555-5555-5555-5555-555555555555';
const PLATFORM_ADMIN_ID = '77777777-7777-7777-7777-777777777777';

function auth(id: string, role: AuthUserRole): AuthUser {
  return { id, role, email: `${role}@novis.app`, status: 'active' };
}

const mcQuestion = () =>
  makeQuestion({
    correctKey: 'b',
    essayRubric: 'راهنمای مخفی',
    visibility: 'catalog',
    ownerUserId: TEACHER_ID,
  });

describe('serializeQuestion answer-key redaction (#13)', () => {
  it('hides correctKey and essayRubric from students and parents', () => {
    for (const user of [
      auth(STUDENT_ID, 'student'),
      auth(PARENT_ID, 'parent'),
    ]) {
      const serialized = serializeQuestion(mcQuestion(), user);
      expect(serialized.correctKey).toBeNull();
      expect(serialized.essayRubric).toBeNull();
      expect(serialized.canEdit).toBe(false);
    }
  });

  it('shows the key to staff roles', () => {
    for (const user of [
      auth(TEACHER_ID, 'teacher'),
      auth('88888888-8888-8888-8888-888888888888', 'teacher'),
      auth(ADMIN_ID, 'school_admin'),
      auth(PLATFORM_ADMIN_ID, 'platform_admin'),
    ]) {
      const serialized = serializeQuestion(mcQuestion(), user);
      expect(serialized.correctKey).toBe('b');
      expect(serialized.essayRubric).toBe('راهنمای مخفی');
    }
  });

  it('shows the key to the owner-editor even without a staff role', () => {
    const ownerStudent = auth(STUDENT_ID, 'student');
    const owned = mcQuestion();
    owned.ownerUserId = STUDENT_ID;
    const serialized = serializeQuestion(owned, ownerStudent);
    expect(serialized.canEdit).toBe(true);
    expect(serialized.correctKey).toBe('b');
    expect(serialized.essayRubric).toBe('راهنمای مخفی');
  });

  it('denies the key when no user is supplied', () => {
    const serialized = serializeQuestion(mcQuestion());
    expect(serialized.correctKey).toBeNull();
    expect(serialized.essayRubric).toBeNull();
    expect(serialized.canEdit).toBe(false);
  });
});

describe('serializeExam answer-key redaction (#13)', () => {
  function makeExam(): ExamRecord {
    const question = mcQuestion();
    return {
      id: 'exam-1',
      creatorUserId: TEACHER_ID,
      ownerStudentId: STUDENT_ID,
      title: 'آزمون ریاضی',
      grade: 9,
      subject: 'math',
      topic: null,
      difficulty: null,
      status: 'ready',
      questionCount: 1,
      includeAnswerKey: true,
      access: 'owner',
      durationMinutes: 30,
      createdAt: new Date('2026-08-25T10:00:00.000Z'),
      updatedAt: new Date('2026-08-25T10:00:00.000Z'),
      questions: [
        {
          id: 'eq1',
          questionId: question.id,
          sortOrder: 1,
          points: 2,
          question,
        },
      ],
    };
  }

  it('hides nested keys from the student owner of the exam', () => {
    const serialized = serializeExam(makeExam(), auth(STUDENT_ID, 'student'));
    expect(serialized.questions?.[0].question.correctKey).toBeNull();
    expect(serialized.questions?.[0].question.essayRubric).toBeNull();
  });

  it('keeps nested keys for staff callers', () => {
    const serialized = serializeExam(makeExam(), auth(TEACHER_ID, 'teacher'));
    expect(serialized.questions?.[0].question.correctKey).toBe('b');
    expect(serialized.questions?.[0].question.essayRubric).toBe('راهنمای مخفی');
  });
});

describe('GetExamUseCase answer-key redaction (#13)', () => {
  const profiles = {
    requireLinkedChild: jest.fn(() => Promise.resolve({ id: STUDENT_ID })),
  } as unknown as ProfileFacade;

  async function seedExam(includeAnswerKey: boolean) {
    const bank = new InMemoryQuestionBankRepository();
    const exams = new InMemoryExamRepository(bank);
    const question = mcQuestion();
    bank.seed(question);
    const exam = await exams.create({
      id: 'exam-1',
      creatorUserId: STUDENT_ID,
      ownerStudentId: STUDENT_ID,
      title: 'آزمون دانش‌آموز',
      grade: 9,
      subject: 'math',
      topic: null,
      difficulty: null,
      status: 'ready',
      includeAnswerKey,
      access: 'owner',
      durationMinutes: 30,
      questions: [
        { id: 'eq1', questionId: question.id, sortOrder: 1, points: 2 },
      ],
    });
    return { exams, exam };
  }

  it('nulls keys for the student owner even when includeAnswerKey is set', async () => {
    const { exams, exam } = await seedExam(true);
    const result = await new GetExamUseCase(exams, profiles).execute(
      auth(STUDENT_ID, 'student'),
      exam.id,
    );
    expect(result.questions?.[0].question.correctKey).toBeNull();
    expect(result.questions?.[0].question.essayRubric).toBeNull();
  });

  it('keeps keys for a teacher creator', async () => {
    const bank = new InMemoryQuestionBankRepository();
    const exams = new InMemoryExamRepository(bank);
    const question = mcQuestion();
    bank.seed(question);
    const exam = await exams.create({
      id: 'exam-2',
      creatorUserId: TEACHER_ID,
      ownerStudentId: null,
      title: 'آزمون معلم',
      grade: 9,
      subject: 'math',
      topic: null,
      difficulty: null,
      status: 'ready',
      includeAnswerKey: false,
      access: 'public',
      durationMinutes: 30,
      questions: [
        { id: 'eq1', questionId: question.id, sortOrder: 1, points: 2 },
      ],
    });
    const result = await new GetExamUseCase(exams, profiles).execute(
      auth(TEACHER_ID, 'teacher'),
      exam.id,
    );
    expect(result.questions?.[0].question.correctKey).toBe('b');
  });
});
