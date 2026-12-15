import type { ExamQuestionLink } from './exam';
import type { ExamAttemptRecord, ExamAnswerRecord } from './attempt';
import { round2 } from './scoring';

export const SCORE_BUCKETS = [
  '0-19',
  '20-39',
  '40-59',
  '60-79',
  '80-100',
] as const;

export type ScoreBucketView = { bucket: string; count: number };
export type ChoiceCountView = {
  key: string;
  count: number;
  isCorrect: boolean;
};
export type QuestionAnalysisView = {
  examQuestionId: string;
  sortOrder: number;
  stem: string;
  type: string;
  points: number;
  answered: number;
  correct: number;
  blank: number;
  correctRate: number;
  choices: ChoiceCountView[];
  misconception: string | null;
};
export type TopicRateView = {
  topic: string;
  correctRate: number;
  answered: number;
};
export type TimelinePointView = {
  date: string;
  attempts: number;
  averagePercent: number;
};

export type AnalysisAttempt = Pick<
  ExamAttemptRecord,
  'score' | 'maxScore' | 'startedAt' | 'answers'
>;

export function attemptPercent(attempt: {
  score: number | null;
  maxScore: number;
}): number {
  if (attempt.score == null || attempt.maxScore <= 0) return 0;
  return round2((attempt.score / attempt.maxScore) * 100);
}

export function averagePercent(attempts: AnalysisAttempt[]): number {
  if (attempts.length === 0) return 0;
  return round2(
    attempts.reduce((sum, attempt) => sum + attemptPercent(attempt), 0) /
      attempts.length,
  );
}

/** Always returns every bucket (including zeros) for a stable chart axis. */
export function scoreDistribution(
  attempts: AnalysisAttempt[],
): ScoreBucketView[] {
  const counts = new Map<string, number>(
    SCORE_BUCKETS.map((bucket) => [bucket, 0]),
  );
  for (const attempt of attempts) {
    const percent = attemptPercent(attempt);
    const index = Math.min(4, Math.max(0, Math.floor(percent / 20)));
    const bucket = SCORE_BUCKETS[index];
    counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
  }
  return SCORE_BUCKETS.map((bucket) => ({
    bucket,
    count: counts.get(bucket) ?? 0,
  }));
}

function isBlankAnswer(answer: ExamAnswerRecord | undefined): boolean {
  if (!answer) return true;
  return (
    (answer.selectedKey?.trim() ?? '').length === 0 &&
    (answer.essayText?.trim() ?? '').length === 0
  );
}

export function questionAnalysis(
  questions: ExamQuestionLink[],
  attempts: AnalysisAttempt[],
): QuestionAnalysisView[] {
  return [...questions]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((link) => {
      const question = link.question;
      const answers = attempts
        .map((attempt) =>
          attempt.answers?.find((answer) => answer.examQuestionId === link.id),
        )
        .filter((answer): answer is ExamAnswerRecord => Boolean(answer));
      const nonBlank = answers.filter((answer) => !isBlankAnswer(answer));
      const correct = answers.filter(
        (answer) => answer.isCorrect === true,
      ).length;
      const blank = answers.length - nonBlank.length;

      const choiceCounts = new Map<string, number>();
      for (const answer of nonBlank) {
        if (!answer.selectedKey) continue;
        choiceCounts.set(
          answer.selectedKey,
          (choiceCounts.get(answer.selectedKey) ?? 0) + 1,
        );
      }
      const choices: ChoiceCountView[] = (question.choices ?? []).map(
        (choice) => ({
          key: choice.key,
          count: choiceCounts.get(choice.key) ?? 0,
          isCorrect: question.correctKey === choice.key,
        }),
      );
      const wrongChoices = choices
        .filter((choice) => !choice.isCorrect)
        .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
      const mostPicked = wrongChoices[0];
      const misconception =
        mostPicked && mostPicked.count > 0
          ? (question.choices?.find((choice) => choice.key === mostPicked.key)
              ?.text ?? null)
          : null;

      return {
        examQuestionId: link.id,
        sortOrder: link.sortOrder,
        stem: question.stem,
        type: question.type,
        points: link.points,
        answered: nonBlank.length,
        correct,
        blank,
        correctRate:
          nonBlank.length > 0 ? round2((correct / nonBlank.length) * 100) : 0,
        choices,
        misconception,
      };
    });
}

export function topicRates(
  questions: ExamQuestionLink[],
  attempts: AnalysisAttempt[],
): TopicRateView[] {
  const byTopic = new Map<string, { answered: number; correct: number }>();
  for (const link of questions) {
    const topic = link.question.topic || 'سایر';
    const row = byTopic.get(topic) ?? { answered: 0, correct: 0 };
    for (const attempt of attempts) {
      const answer = attempt.answers?.find(
        (item) => item.examQuestionId === link.id,
      );
      if (!answer || isBlankAnswer(answer)) continue;
      row.answered += 1;
      if (answer.isCorrect === true) row.correct += 1;
    }
    byTopic.set(topic, row);
  }
  return [...byTopic.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'fa'))
    .map(([topic, row]) => ({
      topic,
      answered: row.answered,
      correctRate:
        row.answered > 0 ? round2((row.correct / row.answered) * 100) : 0,
    }));
}

export function tehranDayKey(value: Date): string {
  return new Date(value.getTime() + 3.5 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

export function timeline(attempts: AnalysisAttempt[]): TimelinePointView[] {
  const byDay = new Map<string, { attempts: number; total: number }>();
  for (const attempt of attempts) {
    const day = tehranDayKey(attempt.startedAt);
    const row = byDay.get(day) ?? { attempts: 0, total: 0 };
    row.attempts += 1;
    row.total += attemptPercent(attempt);
    byDay.set(day, row);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, row]) => ({
      date,
      attempts: row.attempts,
      averagePercent: round2(row.total / row.attempts),
    }));
}
