import type { AuthUser } from '../../../common/auth';
import { assertCanManageExamAttempts, assertCanTakeExam } from './exam-access';

const student = (id: string): AuthUser => ({
  id,
  role: 'student',
  email: `${id}@novis.app`,
  status: 'active',
});

const exam = {
  creatorUserId: 'teacher-1',
  ownerStudentId: null as string | null,
  grade: 9,
  access: 'public' as 'owner' | 'cohort' | 'public',
  status: 'ready' as const,
  questionCount: 2,
  questions: [] as never[],
};

describe('exam access policy', () => {
  it('allows any student for a public ready exam', () => {
    expect(() =>
      assertCanTakeExam({
        authUser: student('s1'),
        exam,
        student: { grade: 10, track: null },
        intendedStudent: null,
      }),
    ).not.toThrow();
  });

  it('restricts owner exams to the intended student', () => {
    const owner = { ...exam, access: 'owner' as const, ownerStudentId: 's1' };
    expect(() =>
      assertCanTakeExam({
        authUser: student('s1'),
        exam: owner,
        student: { grade: 9, track: null },
        intendedStudent: { grade: 9, track: null },
      }),
    ).not.toThrow();
    expect(() =>
      assertCanTakeExam({
        authUser: student('s2'),
        exam: owner,
        student: { grade: 9, track: null },
        intendedStudent: { grade: 9, track: null },
      }),
    ).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
  });

  it('matches grade and intended track for cohort exams', () => {
    const cohort = { ...exam, access: 'cohort' as const };
    expect(() =>
      assertCanTakeExam({
        authUser: student('s1'),
        exam: cohort,
        student: { grade: 9, track: 'science' },
        intendedStudent: { grade: 9, track: 'science' },
      }),
    ).not.toThrow();
    expect(() =>
      assertCanTakeExam({
        authUser: student('s2'),
        exam: cohort,
        student: { grade: 8, track: 'science' },
        intendedStudent: { grade: 9, track: 'science' },
      }),
    ).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(() =>
      assertCanTakeExam({
        authUser: student('s3'),
        exam: cohort,
        student: { grade: 9, track: 'humanities' },
        intendedStudent: { grade: 9, track: 'science' },
      }),
    ).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
  });

  it('denies teachers and non-ready exams', () => {
    const teacher: AuthUser = {
      id: 'teacher-1',
      role: 'teacher',
      email: 't@novis.app',
      status: 'active',
    };
    expect(() =>
      assertCanTakeExam({
        authUser: teacher,
        exam,
        student: { grade: 9, track: null },
        intendedStudent: null,
      }),
    ).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(() =>
      assertCanTakeExam({
        authUser: student('s1'),
        exam: { ...exam, status: 'draft' },
        student: { grade: 9, track: null },
        intendedStudent: null,
      }),
    ).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
  });

  it('lets only the creator manage attempts', () => {
    expect(() =>
      assertCanManageExamAttempts({ ...student('teacher-1') }, exam),
    ).not.toThrow();
    expect(() => assertCanManageExamAttempts(student('s1'), exam)).toThrow(
      expect.objectContaining({ code: 'FORBIDDEN' }),
    );
  });
});
