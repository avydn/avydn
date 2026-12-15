import type { BenchmarkPoint } from '../../domain/rank-estimate';

export const RANK_BENCHMARK_REPOSITORY = Symbol('RANK_BENCHMARK_REPOSITORY');

export interface RankBenchmarkRepository {
  list(year: number, track: string | null): Promise<BenchmarkPoint[]>;
}
