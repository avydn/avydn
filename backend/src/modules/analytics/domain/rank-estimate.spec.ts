import { estimateRank, interpolate, TRAZ_MAX, TRAZ_MIN } from './rank-estimate';

const benchmarks = [
  { traz: 7000, rank: 100000 },
  { traz: 9000, rank: 30000 },
  { traz: 11000, rank: 5000 },
  { traz: 13000, rank: 1 },
];

function input(overrides = {}) {
  return {
    enabled: true,
    attempts: 5,
    questions: 50,
    studyDays: 10,
    accuracy: 70,
    topicCoverage: 0.6,
    studyConsistency: 0.5,
    cohortScores: Array.from({ length: 30 }, (_, i) => 40 + i),
    benchmarks,
    ...overrides,
  };
}

describe('rank estimate domain', () => {
  it('is disabled when the flag is off', () => {
    expect(estimateRank(input({ enabled: false }))).toMatchObject({
      enabled: false,
      reason: 'disabled',
    });
  });

  it('requires at least three attempts and five study days', () => {
    expect(estimateRank(input({ attempts: 2 }))).toMatchObject({
      enabled: false,
      reason: 'insufficient_data',
    });
    expect(estimateRank(input({ studyDays: 2 }))).toMatchObject({
      enabled: false,
      reason: 'insufficient_data',
    });
  });

  it('maps traz monotonically and clamps to benchmark bounds', () => {
    const low = estimateRank(
      input({ accuracy: 10, topicCoverage: 0, studyConsistency: 0 }),
    );
    const high = estimateRank(
      input({ accuracy: 95, topicCoverage: 1, studyConsistency: 1 }),
    );
    expect(low.enabled && high.enabled).toBe(true);
    if (!low.enabled || !high.enabled) return;
    expect(low.traz).toBeGreaterThanOrEqual(TRAZ_MIN);
    expect(high.traz).toBeLessThanOrEqual(TRAZ_MAX);
    expect(high.rank).toBeLessThan(low.rank);
    expect(low.rankRange[0]).toBeLessThanOrEqual(low.rank);
    expect(low.rankRange[1]).toBeGreaterThanOrEqual(low.rank);
  });

  it('interpolates exact points and clamps outside the range', () => {
    expect(interpolate(benchmarks, 9000)).toBe(30000);
    expect(interpolate(benchmarks, 1000)).toBe(100000);
    expect(interpolate(benchmarks, 20000)).toBe(1);
  });

  it('marks low confidence for a small cohort', () => {
    const result = estimateRank(input({ cohortScores: [40, 60] }));
    expect(result.enabled).toBe(true);
    if (result.enabled) expect(result.confidence).toBe('low');
  });

  it('includes an explicit non-official disclaimer', () => {
    const result = estimateRank(input());
    expect(result.enabled).toBe(true);
    if (result.enabled) expect(result.official).toBe(false);
    if (result.enabled) expect(result.disclaimer).toContain('غیررسمی');
  });
});
