import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import type { BenchmarkPoint } from '../../domain/rank-estimate';
import type { RankBenchmarkRepository } from './rank-benchmark.repository';

@Injectable()
export class PrismaRankBenchmarkRepository implements RankBenchmarkRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(year: number, track: string | null): Promise<BenchmarkPoint[]> {
    const rows = await this.prisma.rankBenchmark.findMany({
      where: { year, ...(track ? { track } : {}) },
      orderBy: { traz: 'asc' },
      select: { traz: true, rank: true },
    });
    return rows.map((row) => ({ traz: row.traz, rank: row.rank }));
  }
}
