import type { RankEstimateView } from './desktop';

export type BenchmarkPoint = { traz: number; rank: number };

export type RankEstimateInput = {
  enabled: boolean;
  attempts: number;
  questions: number;
  studyDays: number;
  accuracy: number;
  topicCoverage: number;
  studyConsistency: number;
  cohortScores: number[];
  benchmarks: BenchmarkPoint[];
  now?: Date;
};

export const RANK_MIN_ATTEMPTS = 3;
export const RANK_MIN_STUDY_DAYS = 5;
export const TRAZ_MIN = 4000;
export const TRAZ_MAX = 10000;
export const TRAZ_RANGE_HALF = 250;

const WEIGHTS = { exam: 0.5, coverage: 0.3, consistency: 0.2 } as const;

export const DISCLAIMER =
  'تخمین غیررسمی و صرفاً راهنمایی است و رتبه واقعی کنکور نیست.';

export function estimateRank(input: RankEstimateInput): RankEstimateView {
  if (!input.enabled) {
    return { enabled: false, reason: 'disabled', required: {} };
  }
  if (
    input.attempts < RANK_MIN_ATTEMPTS ||
    input.studyDays < RANK_MIN_STUDY_DAYS
  ) {
    return {
      enabled: false,
      reason: 'insufficient_data',
      required: {
        attempts: RANK_MIN_ATTEMPTS,
        studyDays: RANK_MIN_STUDY_DAYS,
      },
    };
  }
  if (input.benchmarks.length === 0) {
    return { enabled: false, reason: 'insufficient_data', required: {} };
  }

  const accuracy = clamp(input.accuracy, 0, 100);
  const coverage = clamp(input.topicCoverage, 0, 1);
  const consistency = clamp(input.studyConsistency, 0, 1);
  const score =
    WEIGHTS.exam * (accuracy / 100) +
    WEIGHTS.coverage * coverage +
    WEIGHTS.consistency * consistency;
  const traz = Math.round(TRAZ_MIN + score * (TRAZ_MAX - TRAZ_MIN));
  const trazRange: [number, number] = [
    Math.max(TRAZ_MIN, traz - TRAZ_RANGE_HALF),
    Math.min(TRAZ_MAX, traz + TRAZ_RANGE_HALF),
  ];
  const rankRange: [number, number] = [
    interpolate(input.benchmarks, trazRange[1]),
    interpolate(input.benchmarks, trazRange[0]),
  ];
  const percentile = percentileOf(input.cohortScores, accuracy);
  const confidence = confidenceOf(input.attempts, input.cohortScores.length);

  return {
    enabled: true,
    official: false,
    disclaimer: DISCLAIMER,
    traz,
    trazRange,
    percentile,
    rank: interpolate(input.benchmarks, traz),
    rankRange,
    cohortSize: input.cohortScores.length,
    confidence,
    sample: {
      attempts: input.attempts,
      questions: input.questions,
      studyDays: input.studyDays,
    },
    factors: [
      { id: 'exam_accuracy', weight: WEIGHTS.exam, value: round1(accuracy) },
      {
        id: 'topic_coverage',
        weight: WEIGHTS.coverage,
        value: round1(coverage * 100),
      },
      {
        id: 'study_consistency',
        weight: WEIGHTS.consistency,
        value: round1(consistency * 100),
      },
    ],
    generatedAt: (input.now ?? new Date()).toISOString(),
  };
}

export function interpolate(points: BenchmarkPoint[], traz: number): number {
  const sorted = [...points].sort((a, b) => a.traz - b.traz);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (!first || !last) return 0;
  if (traz <= first.traz) return first.rank;
  if (traz >= last.traz) return last.rank;
  for (let index = 1; index < sorted.length; index += 1) {
    const upper = sorted[index];
    const lower = sorted[index - 1];
    if (!upper || !lower || traz > upper.traz) continue;
    const ratio = (traz - lower.traz) / (upper.traz - lower.traz || 1);
    return Math.round(lower.rank + ratio * (upper.rank - lower.rank));
  }
  return last.rank;
}

function percentileOf(scores: number[], accuracy: number): number {
  if (scores.length === 0) return 50;
  const below = scores.filter((score) => score < accuracy).length;
  return Math.round((below / scores.length) * 100);
}

function confidenceOf(attempts: number, cohortSize: number) {
  if (cohortSize < 20 || attempts < 5) return 'low';
  if (cohortSize < 60 || attempts < 10) return 'medium';
  return 'high';
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
