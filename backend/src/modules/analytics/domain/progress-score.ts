export const BASELINE_SCORE = 45;
export const PEER_FALLBACK_AVERAGE = 58;
export const MIN_SCORE = 18;
export const MAX_SCORE = 96;
export const MIN_PEER_COHORT = 2;

export function clampScore(
  value: number,
  min = MIN_SCORE,
  max = MAX_SCORE,
): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Engagement proxy from tutor questions in a window. Idle subjects stay at baseline. */
export function subjectScore(
  questions: number,
  activeDays: number,
  daysSinceLast: number | null,
): number {
  if (questions <= 0) return BASELINE_SCORE;
  const recency = daysSinceLast ?? 28;
  const raw =
    40 + 12 * Math.log2(1 + questions) + 3 * activeDays - 1.5 * recency;
  return clampScore(raw);
}

export function meanScore(scores: number[], empty = BASELINE_SCORE): number {
  if (scores.length === 0) return empty;
  return Math.round(
    scores.reduce((sum, score) => sum + score, 0) / scores.length,
  );
}

export function peerAverage(peerScores: number[], cohortSize: number): number {
  if (cohortSize < MIN_PEER_COHORT) return PEER_FALLBACK_AVERAGE;
  return meanScore(peerScores, PEER_FALLBACK_AVERAGE);
}

export function topicMastery(
  userQuestions: number,
  assistantReplies: number,
  conversationCount: number,
): number {
  const depth = assistantReplies / Math.max(conversationCount, 1);
  const raw =
    30 + 10 * Math.min(depth, 6) - 4 * Math.max(userQuestions - depth, 0);
  return clampScore(raw, 15, 95);
}

export function studyDurationMinutes(mastery: number): number {
  return clampScore(20 + (100 - mastery) / 4, 20, 45);
}
