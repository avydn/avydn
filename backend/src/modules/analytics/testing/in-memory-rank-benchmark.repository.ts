/* eslint-disable @typescript-eslint/require-await */
import type { BenchmarkPoint } from '../domain/rank-estimate';
import type { RankBenchmarkRepository } from '../infrastructure/persistence/rank-benchmark.repository';

export class InMemoryRankBenchmarkRepository implements RankBenchmarkRepository {
  constructor(private readonly points: BenchmarkPoint[] = []) {}

  async list(): Promise<BenchmarkPoint[]> {
    return this.points.map((point) => ({ ...point }));
  }
}
