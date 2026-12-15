import {
  BASELINE_SCORE,
  clampScore,
  meanScore,
  peerAverage,
  PEER_FALLBACK_AVERAGE,
  subjectScore,
  topicMastery,
} from './progress-score';

describe('progress-score', () => {
  it('returns baseline when there are no questions', () => {
    expect(subjectScore(0, 0, null)).toBe(BASELINE_SCORE);
  });

  it('scores engagement with the documented formula', () => {
    // 40 + 12*log2(4) + 3*2 - 1.5*1 = 68.5 → 69
    expect(subjectScore(3, 2, 1)).toBe(69);
  });

  it('clamps to the documented bounds', () => {
    expect(clampScore(10)).toBe(18);
    expect(clampScore(120)).toBe(96);
  });

  it('uses the anonymous peer fallback for tiny cohorts', () => {
    expect(peerAverage([80, 70], 1)).toBe(PEER_FALLBACK_AVERAGE);
    expect(peerAverage([80, 70], 2)).toBe(75);
  });

  it('averages scores with rounding', () => {
    expect(meanScore([45, 46])).toBe(46);
    expect(meanScore([])).toBe(BASELINE_SCORE);
  });

  it('derives topic mastery from depth vs repeats', () => {
    expect(topicMastery(1, 1, 1)).toBe(40);
    expect(topicMastery(5, 5, 1)).toBe(80);
  });
});
