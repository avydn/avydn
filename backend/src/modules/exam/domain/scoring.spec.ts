import type { ScoringQuestion } from './scoring';
import { gradeAttempt, round2, scoreFromSavedAnswers } from './scoring';

const questions: ScoringQuestion[] = [
  {
    examQuestionId: 'q1',
    sortOrder: 1,
    type: 'multiple_choice',
    points: 3,
    topic: 'معادله',
    correctKey: 'a',
    choices: [
      { key: 'a', text: 'الف' },
      { key: 'b', text: 'ب' },
    ],
  },
  {
    examQuestionId: 'q2',
    sortOrder: 2,
    type: 'multiple_choice',
    points: 3,
    topic: 'معادله',
    correctKey: 'b',
    choices: [
      { key: 'a', text: 'الف' },
      { key: 'b', text: 'ب' },
    ],
  },
  {
    examQuestionId: 'q3',
    sortOrder: 3,
    type: 'essay',
    points: 4,
    topic: 'کاربرد',
    correctKey: null,
    choices: null,
  },
];

describe('scoring domain', () => {
  it('grades correct, wrong and blank MC answers with fixed precision', () => {
    const result = gradeAttempt(questions, [
      { examQuestionId: 'q1', selectedKey: 'a' },
      { examQuestionId: 'q2', selectedKey: 'a' },
    ]);
    expect(result.score).toBe(3);
    expect(result.maxScore).toBe(10);
    expect(result.percent).toBe(30);
    expect(result.correctCount).toBe(1);
    expect(result.wrongCount).toBe(1);
    expect(result.blankCount).toBe(1);
    expect(result.answers).toEqual([
      expect.objectContaining({
        isCorrect: true,
        awardedPoints: 3,
        grader: 'auto',
      }),
      expect.objectContaining({
        isCorrect: false,
        awardedPoints: 0,
        grader: 'auto',
      }),
      expect.objectContaining({ isCorrect: false, awardedPoints: 0 }),
    ]);
  });

  it('never auto-scores essays but keeps their points in maxScore', () => {
    const result = gradeAttempt(questions, [
      { examQuestionId: 'q1', selectedKey: 'a' },
      { examQuestionId: 'q2', selectedKey: 'b' },
      { examQuestionId: 'q3', essayText: 'پاسخ تشریحی' },
    ]);
    expect(result.score).toBe(6);
    expect(result.maxScore).toBe(10);
    expect(result.percent).toBe(60);
    expect(result.essayPendingCount).toBe(1);
    expect(result.answers[2]).toEqual({
      examQuestionId: 'q3',
      isCorrect: null,
      awardedPoints: null,
      grader: null,
      essayPending: true,
    });
  });

  it('rounds to two decimals and reports topic breakdown', () => {
    expect(round2(1.005)).toBe(1.01);
    const result = gradeAttempt(questions.slice(0, 2), [
      { examQuestionId: 'q1', selectedKey: 'a' },
    ]);
    expect(result.percent).toBe(50);
    expect(result.topicBreakdown).toEqual([
      { topic: 'معادله', correct: 1, total: 2, percent: 50 },
    ]);
  });

  it('rebuilds the same result from saved answer rows', () => {
    const drafts: Array<{
      examQuestionId: string;
      selectedKey: string | null;
      essayText: string | null;
    }> = [
      { examQuestionId: 'q1', selectedKey: 'a', essayText: null },
      { examQuestionId: 'q3', selectedKey: null, essayText: 'متن' },
    ];
    expect(scoreFromSavedAnswers(questions, drafts)).toEqual(
      gradeAttempt(questions, drafts),
    );
  });
});
