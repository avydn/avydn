import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../../common/auth';
import { ExamFacade } from '../../exam/application/exam.facade';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { WorkspaceFacade } from '../../workspace/application/workspace.facade';
import { addDayKey, tehranDayKey } from '../../workspace/domain/dates';
import { AnalyticsDomainError } from '../domain/analytics.errors';
import type { RankEstimateView } from '../domain/desktop';
import { estimateRank } from '../domain/rank-estimate';
import { RANK_BENCHMARK_REPOSITORY } from '../infrastructure/persistence/rank-benchmark.repository';
import type { RankBenchmarkRepository } from '../infrastructure/persistence/rank-benchmark.repository';

function jalaliYear(now: Date): number {
  const formatted = new Intl.DateTimeFormat('en-US', {
    calendar: 'persian',
    timeZone: 'Asia/Tehran',
    year: 'numeric',
  }).format(now);
  return Number(formatted.replace(/[^\d]/g, '')) || 1404;
}

@Injectable()
export class EstimateRankUseCase {
  constructor(
    private readonly profiles: ProfileFacade,
    private readonly exams: ExamFacade,
    private readonly workspace: WorkspaceFacade,
    @Inject(RANK_BENCHMARK_REPOSITORY)
    private readonly benchmarks: RankBenchmarkRepository,
    private readonly config: ConfigService,
  ) {}

  async execute(authUser: AuthUser): Promise<RankEstimateView> {
    if (authUser.role !== 'student') {
      throw new AnalyticsDomainError(
        'FORBIDDEN',
        'تخمین رتبه فقط برای دانشآموز است.',
      );
    }
    return this.forStudent(authUser.id);
  }

  /** Trusted student id; used by the report card. */
  async forStudent(
    studentId: string,
    now = new Date(),
  ): Promise<RankEstimateView> {
    const enabled =
      this.config.get<boolean>('app.analytics.rankEstimationEnabled') ?? true;
    if (!enabled) {
      return { enabled: false, reason: 'disabled', required: {} };
    }

    const [snapshot, signals, study] = await Promise.all([
      this.profiles.studentSnapshot(studentId).catch(() => null),
      this.exams.getStudentExamSignals(studentId).catch(() => null),
      this.workspace
        .getStudyRange(
          studentId,
          addDayKey(tehranDayKey(now), -89),
          tehranDayKey(now),
        )
        .catch(() => null),
    ]);

    const cohortIds = snapshot?.grade
      ? await this.profiles
          .listCohortStudentIds(
            snapshot.grade,
            snapshot.track ?? null,
            studentId,
          )
          .catch(() => [])
      : [];
    const cohortScores = await Promise.all(
      cohortIds.slice(0, 50).map(async (id) => {
        const result = await this.exams
          .getStudentExamSignals(id)
          .catch(() => null);
        return result?.averagePercent ?? 0;
      }),
    );

    const benchmarks = await this.benchmarks
      .list(jalaliYear(now), snapshot?.track ?? null)
      .catch(() => []);

    return estimateRank({
      enabled,
      attempts: signals?.attempts ?? 0,
      questions:
        signals?.topicAccuracy.reduce(
          (sum, topic) => sum + topic.answered,
          0,
        ) ?? 0,
      studyDays: study?.activeDays ?? 0,
      accuracy: signals?.averagePercent ?? 0,
      topicCoverage: Math.min(1, (signals?.topicAccuracy.length ?? 0) / 10),
      studyConsistency: Math.min(1, (study?.activeDays ?? 0) / 30),
      cohortScores,
      benchmarks,
      now,
    });
  }
}
