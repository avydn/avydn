import type { AnswerDraft, ExamGrader } from './attempt';
import type { QuestionChoice, QuestionType } from './question';

export type ScoringQuestion = {
  examQuestionId: string;
  sortOrder: number;
  type: QuestionType;
  points: number;
  topic: string;
  correctKey: string | null;
  choices: QuestionChoice[] | null;
};

export type ScoredAnswer = {
  examQuestionId: string;
  isCorrect: boolean | null;
  awardedPoints: number | null;
  grader: ExamGrader | null;
  essayPending: boolean;
};

export type TopicAccuracy = {
  topic: string;
  correct: number;
  total: number;
  percent: number;
};

export type ScoringResult = {
  answers: ScoredAnswer[];
  score: number;
  maxScore: number;
  percent: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  essayPendingCount: number;
  topicBreakdown: TopicAccuracy[];
};

/** Fixed two-decimal precision, independent of locale or database Decimal driver. */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isBlank(answer: AnswerDraft | undefined): boolean {
  if (!answer) return true;
  const selected = answer.selectedKey?.trim() ?? '';
  const essay = answer.essayText?.trim() ?? '';
  return selected.length === 0 && essay.length === 0;
}

/**
 * Multiple choice is auto-graded; essays are never auto-scored. Essay points
 * stay in maxScore and are reported as pending, so the score is comparable
 * across attempts while no teacher decision is invented.
 */
export function gradeAttempt(
  questions: ScoringQuestion[],
  drafts: AnswerDraft[],
): ScoringResult {
  const byQuestion = new Map<string, AnswerDraft>();
  for (const draft of drafts) byQuestion.set(draft.examQuestionId, draft);

  const scored: ScoredAnswer[] = [];
  const topics = new Map<string, { correct: number; total: number }>();
  let score = 0;
  let maxScore = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let blankCount = 0;
  let essayPendingCount = 0;

  for (const question of questions) {
    maxScore += question.points;
    const draft = byQuestion.get(question.examQuestionId);
    const topic = topics.get(question.topic) ?? { correct: 0, total: 0 };
    topic.total += 1;

    if (isBlank(draft)) {
      blankCount += 1;
      scored.push({
        examQuestionId: question.examQuestionId,
        isCorrect: false,
        awardedPoints: 0,
        grader: null,
        essayPending: false,
      });
      topics.set(question.topic, topic);
      continue;
    }

    if (question.type === 'essay') {
      essayPendingCount += 1;
      scored.push({
        examQuestionId: question.examQuestionId,
        isCorrect: null,
        awardedPoints: null,
        grader: null,
        essayPending: true,
      });
      topics.set(question.topic, topic);
      continue;
    }

    const correct =
      question.correctKey != null && draft?.selectedKey === question.correctKey;
    const points = correct ? question.points : 0;
    if (correct) {
      correctCount += 1;
      topic.correct += 1;
      score += points;
    } else {
      wrongCount += 1;
    }
    scored.push({
      examQuestionId: question.examQuestionId,
      isCorrect: correct,
      awardedPoints: round2(points),
      grader: 'auto',
      essayPending: false,
    });
    topics.set(question.topic, topic);
  }

  return {
    answers: scored,
    score: round2(score),
    maxScore,
    percent: maxScore > 0 ? round2((score / maxScore) * 100) : 0,
    correctCount,
    wrongCount,
    blankCount,
    essayPendingCount,
    topicBreakdown: [...topics.entries()]
      .sort(([a], [b]) => a.localeCompare(b, 'fa'))
      .map(([topic, value]) => ({
        topic,
        correct: value.correct,
        total: value.total,
        percent:
          value.total > 0 ? round2((value.correct / value.total) * 100) : 0,
      })),
  };
}

/** Rebuilds the stored score from saved answers; used by idempotent reads. */
export function scoreFromSavedAnswers(
  questions: ScoringQuestion[],
  saved: Array<{
    examQuestionId: string;
    selectedKey: string | null;
    essayText: string | null;
  }>,
): ScoringResult {
  return gradeAttempt(
    questions,
    saved.map((answer) => ({
      examQuestionId: answer.examQuestionId,
      selectedKey: answer.selectedKey,
      essayText: answer.essayText,
    })),
  );
}
