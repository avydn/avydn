import { ExamDomainError } from './exam.errors';
import {
  canEditQuestion,
  canViewQuestion,
  questionMatchesAccess,
  resolveQuestionOwnership,
  resolveUpdateOwnership,
  accessForUser,
} from './question-access';
import { validateQuestionDraft } from './question';
import type { AuthUser } from '../../../common/auth';
import { makeQuestion } from '../testing/in-memory-exam.repository';

const TEACHER: AuthUser = {
  id: '33333333-3333-3333-3333-333333333333',
  role: 'teacher',
  email: 'teacher@novis.app',
  status: 'active',
};

const OTHER_TEACHER: AuthUser = {
  id: '44444444-4444-4444-4444-444444444444',
  role: 'teacher',
  email: 'other@novis.app',
  status: 'active',
};

const STUDENT: AuthUser = {
  id: '11111111-1111-1111-1111-111111111111',
  role: 'student',
  email: 'student@novis.app',
  status: 'active',
};

const ADMIN: AuthUser = {
  id: '55555555-5555-5555-5555-555555555555',
  role: 'school_admin',
  email: 'admin@novis.app',
  status: 'active',
};

describe('question draft validation', () => {
  it('accepts a multiple-choice question', () => {
    const draft = validateQuestionDraft({
      type: 'multiple_choice',
      difficulty: 'easy',
      grade: 9,
      subject: 'math',
      topic: 'معادله',
      stem: 'کدام گزینه درست است؟',
      choices: [
        { key: 'a', text: '۱' },
        { key: 'b', text: '۲' },
      ],
      correctKey: 'a',
    });
    expect(draft.visibility).toBe('private');
    expect(draft.source).toBe('authored');
    expect(draft.correctKey).toBe('a');
  });

  it('rejects a correct key that is not among choices', () => {
    expect(() =>
      validateQuestionDraft({
        type: 'multiple_choice',
        difficulty: 'easy',
        grade: 9,
        subject: 'math',
        topic: 'معادله',
        stem: 'کدام گزینه درست است؟',
        choices: [
          { key: 'a', text: '۱' },
          { key: 'b', text: '۲' },
        ],
        correctKey: 'c',
      }),
    ).toThrow(ExamDomainError);
  });
});

describe('question access', () => {
  const catalog = makeQuestion({ visibility: 'catalog', ownerUserId: null });
  const shared = makeQuestion({
    visibility: 'shared',
    ownerUserId: TEACHER.id,
  });
  const priv = makeQuestion({
    visibility: 'private',
    ownerUserId: TEACHER.id,
  });

  it('hides teacher-authored questions from students', () => {
    const access = accessForUser(STUDENT);
    expect(questionMatchesAccess(catalog, access)).toBe(true);
    expect(questionMatchesAccess(shared, access)).toBe(false);
    expect(questionMatchesAccess(priv, access)).toBe(false);
    expect(canViewQuestion(STUDENT, shared)).toBe(false);
  });

  it('lets other teachers see shared items but not private ones', () => {
    expect(canViewQuestion(OTHER_TEACHER, shared)).toBe(true);
    expect(canViewQuestion(OTHER_TEACHER, priv)).toBe(false);
    expect(canEditQuestion(OTHER_TEACHER, shared)).toBe(false);
    expect(canEditQuestion(TEACHER, priv)).toBe(true);
  });

  it('lets school admins edit the official catalog', () => {
    expect(canEditQuestion(ADMIN, catalog)).toBe(true);
    expect(canEditQuestion(TEACHER, catalog)).toBe(false);
  });

  it('forbids teachers from publishing to the official catalog', () => {
    expect(() => resolveQuestionOwnership(TEACHER, 'catalog')).toThrow(
      ExamDomainError,
    );
    expect(resolveQuestionOwnership(ADMIN, 'catalog')).toEqual({
      ownerUserId: ADMIN.id,
      visibility: 'catalog',
    });
  });

  it('keeps newlines in the stem', () => {
    const draft = validateQuestionDraft({
      type: 'essay',
      difficulty: 'medium',
      grade: 9,
      subject: 'persian',
      topic: 'انشا',
      stem: 'بند اول\nبند دوم را بنویسید.',
    });
    expect(draft.stem).toContain('\n');
  });

  it('blocks school admins from taking a catalog item private', () => {
    const catalog = makeQuestion({ visibility: 'catalog', ownerUserId: null });
    expect(() => resolveUpdateOwnership(ADMIN, catalog, 'private')).toThrow(
      ExamDomainError,
    );
  });
});
