import type { ExamQuestionLink } from './exam';
import type { ExamAttemptRecord } from './attempt';
import {
  attemptPercent,
  averagePercent,
  questionAnalysis,
  scoreDistribution,
  tehranDayKey,
  timeline,
  topicRates,
} from './analytics';
import { makeQuestion } from '../testing/in-memory-exam.repository';

function link(
  id: string,
  topic: string,
  correctKey: string | null,
): ExamQuestionLink {
  const question = makeQuestion({
    id: `bank-${id}`,
    topic,
    correctKey,
    choices: correctKey
      ? [
          { key: 'a', text: 'الف' },
          { key: 'b', text: 'ب' },
        ]
      : null,
  });
  return {
    id,
    questionId: question.id,
    sortOrder: 1,
    points: 1,
    question,
  };
}

function attempt(
  id: string,
  score: number,
  answers: Array<{
    examQuestionId: string;
    selectedKey: string | null;
    isCorrect: boolean | null;
  }>,
  startedAt = new Date('2026-12-08T20:30:00.000Z'),
): ExamAttemptRecord {
  return {
    id,
    examId: 'exam-1',
    studentId: 'student-1',
    status: 'submitted',
    startedAt,
    submittedAt: startedAt,
    gradedAt: null,
    durationSeconds: 120,
    score,
    maxScore: 2,
    correctCount: 0,
    wrongCount: 0,
    blankCount: 0,
    createdAt: startedAt,
    updatedAt: startedAt,
    answers: answers.map((answer) => ({
      id: `${id}-${answer.examQuestionId}`,
      attemptId: id,
      examQuestionId: answer.examQuestionId,
      selectedKey: answer.selectedKey,
      essayText: null,
      isCorrect: answer.isCorrect,
      awardedPoints: answer.isCorrect ? 1 : 0,
      grader: 'auto',
      gradedAt: startedAt,
      updatedAt: startedAt,
    })),
  };
}

describe('exam analytics domain', () => {
  const questions = [link('q1', 'معادله', 'a'), link('q2', 'معادله', 'b')];
  const attempts = [
    attempt('a1', 2, [
      { examQuestionId: 'q1', selectedKey: 'a', isCorrect: true },
      { examQuestionId: 'q2', selectedKey: 'b', isCorrect: true },
    ]),
    attempt('a2', 0, [
      { examQuestionId: 'q1', selectedKey: 'b', isCorrect: false },
      { examQuestionId: 'q2', selectedKey: 'a', isCorrect: false },
    ]),
    attempt('a3', 1, [
      { examQuestionId: 'q1', selectedKey: 'a', isCorrect: true },
    ]),
  ];

  it('computes percentages, buckets and timelines in Tehran days', () => {
    expect(attemptPercent(attempts[0])).toBe(100);
    expect(averagePercent(attempts)).toBe(50);
    expect(scoreDistribution(attempts)).toEqual([
      { bucket: '0-19', count: 1 },
      { bucket: '20-39', count: 0 },
      { bucket: '40-59', count: 1 },
      { bucket: '60-79', count: 0 },
      { bucket: '80-100', count: 1 },
    ]);
    expect(tehranDayKey(attempts[0].startedAt)).toBe('2026-12-09');
    expect(timeline(attempts)).toEqual([
      { date: '2026-12-09', attempts: 3, averagePercent: 50 },
    ]);
  });

  it('finds the most-picked wrong choice as misconception', () => {
    const [first] = questionAnalysis(questions, attempts);
    expect(first.answered).toBe(3);
    expect(first.correct).toBe(2);
    expect(first.blank).toBe(0);
    expect(first.correctRate).toBe(66.67);
    expect(first.misconception).toBe('ب');
    expect(first.choices).toEqual([
      { key: 'a', count: 2, isCorrect: true },
      { key: 'b', count: 1, isCorrect: false },
    ]);
  });

  it('aggregates topic accuracy', () => {
    expect(topicRates(questions, attempts)).toEqual([
      { topic: 'معادله', answered: 5, correctRate: 60 },
    ]);
  });
});
