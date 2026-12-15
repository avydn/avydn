import { FREE_MONTHLY_EXAM_LIMIT, PAID_MONTHLY_EXAM_LIMIT } from './exam-quota';
import { validateCreateExam, validateGenerateExam } from './exam';
import { ExamDomainError } from './exam.errors';

describe('exam domain', () => {
  it('accepts a valid create payload', () => {
    const result = validateCreateExam({
      title: 'آزمون فصل ۳',
      grade: 9,
      subject: 'math',
      topic: 'معادله درجه دو',
      difficulty: 'medium',
      questionIds: ['11111111-1111-1111-1111-111111111111'],
    });
    expect(result.title).toBe('آزمون فصل ۳');
    expect(result.questionIds).toHaveLength(1);
  });

  it('rejects invalid subject', () => {
    expect(() =>
      validateCreateExam({
        title: 'آزمون',
        grade: 9,
        subject: 'not-a-subject',
        questionIds: ['11111111-1111-1111-1111-111111111111'],
      }),
    ).toThrow(ExamDomainError);
  });

  it('validates generate count bounds', () => {
    expect(() =>
      validateGenerateExam({
        title: 'آزمون',
        grade: 9,
        subject: 'math',
        count: 0,
      }),
    ).toThrow(/تعداد سوالات/);
  });

  it('exposes documented quota ceilings', () => {
    expect(FREE_MONTHLY_EXAM_LIMIT).toBe(3);
    expect(PAID_MONTHLY_EXAM_LIMIT).toBe(20);
  });
});
