import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ExamFacade } from '../../exam/application/exam.facade';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { WorkspaceFacade } from '../../workspace/application/workspace.facade';
import {
  addDayKey,
  isDayKey,
  tehranDayKey,
} from '../../workspace/domain/dates';
import { AnalyticsDomainError } from '../domain/analytics.errors';
import type { RankEstimateView } from '../domain/desktop';
import { EstimateRankUseCase } from './estimate-rank.use-case';
import { rethrowProfileError } from './assemble-progress.use-case';

export type ReportCard = {
  student: {
    id: string;
    fullName: string;
    grade: number | null;
    track: string | null;
  };
  period: { from: string; to: string; label: string };
  exams: Array<{
    attemptId: string;
    title: string;
    subject: string;
    score: number;
    maxScore: number;
    percent: number;
    at: string;
  }>;
  subjects: Array<{
    subject: string;
    averagePercent: number;
    attempts: number;
    trend: 'up' | 'down' | 'flat';
  }>;
  study: {
    totalMinutes: number;
    dailyAverage: number;
    activeDays: number;
    targetMinutes: number | null;
  };
  topics: { strong: string[]; weak: string[] };
  rank: RankEstimateView | null;
  generatedAt: string;
};

const DAY_MS = 86_400_000;

/** Whole days between two already-validated day keys. */
function daySpan(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) /
      DAY_MS,
  );
}

/**
 * First-half vs second-half average of one subject's attempts.
 * Fewer than two attempts cannot form both halves, so the trend is flat.
 */
function subjectTrend(percents: number[]): 'up' | 'down' | 'flat' {
  if (percents.length < 2) return 'flat';
  const midpoint = Math.floor(percents.length / 2);
  const first = percents.slice(0, midpoint);
  const second = percents.slice(midpoint);
  const firstAvg = first.reduce((a, b) => a + b, 0) / first.length;
  const secondAvg = second.reduce((a, b) => a + b, 0) / second.length;
  return secondAvg > firstAvg + 2
    ? 'up'
    : secondAvg < firstAvg - 2
      ? 'down'
      : 'flat';
}

@Injectable()
export class GetReportCardUseCase {
  constructor(
    private readonly profiles: ProfileFacade,
    private readonly exams: ExamFacade,
    private readonly workspace: WorkspaceFacade,
    private readonly estimate: EstimateRankUseCase,
  ) {}

  async execute(
    authUser: AuthUser,
    studentId: string,
    period: { from?: string; to?: string } = {},
  ): Promise<ReportCard> {
    if (authUser.role === 'student') {
      if (authUser.id !== studentId) {
        throw new AnalyticsDomainError(
          'FORBIDDEN',
          'فقط کارنامه خودتان را میبینید.',
        );
      }
    } else if (authUser.role === 'parent') {
      await this.profiles
        .requireLinkedChild(authUser, studentId)
        .catch(rethrowProfileError);
    } else {
      throw new AnalyticsDomainError(
        'FORBIDDEN',
        'دسترسی به کارنامه مجاز نیست.',
      );
    }

    // Validate `to` before deriving the default `from`: an impossible day key
    // would otherwise crash addDayKey with a RangeError (500) (#229).
    const to = period.to ?? tehranDayKey();
    if (!isDayKey(to)) {
      throw new AnalyticsDomainError('VALIDATION', 'بازه تاریخ نامعتبر است.');
    }
    const from = period.from ?? addDayKey(to, -89);
    if (!isDayKey(from)) {
      throw new AnalyticsDomainError('VALIDATION', 'بازه تاریخ نامعتبر است.');
    }
    const span = daySpan(from, to);
    if (span < 0 || span > 365) {
      throw new AnalyticsDomainError(
        'VALIDATION',
        'بازه تاریخ معتبر نیست (حداکثر ۳۶۵ روز).',
      );
    }

    const [snapshot, analytics, study, target, rank] = await Promise.all([
      this.profiles.studentSnapshot(studentId).catch(rethrowProfileError),
      this.exams.getStudentAnalytics(authUser, { studentId, from, to }),
      this.workspace.getStudyRange(studentId, from, to),
      this.profiles.getStudyTarget(studentId).catch(() => null),
      this.estimate.forStudent(studentId).catch(() => null),
    ]);

    // Trend per subject (#21): group the chronological attempt rows by the
    // subject each row carries; never reuse the all-subjects series.
    const percentsBySubject = new Map<string, number[]>();
    for (const row of analytics.trend) {
      if (row.percent == null) continue;
      const rows = percentsBySubject.get(row.subject) ?? [];
      rows.push(row.percent);
      percentsBySubject.set(row.subject, rows);
    }
    const subjects: ReportCard['subjects'] = analytics.subjects.map(
      (subject) => ({
        ...subject,
        trend: subjectTrend(percentsBySubject.get(subject.subject) ?? []),
      }),
    );

    return {
      student: {
        id: studentId,
        fullName: snapshot.fullName ?? 'دانشآموز',
        grade: snapshot.grade,
        track: snapshot.track,
      },
      period: { from, to, label: `${from} تا ${to}` },
      exams: analytics.trend.map((attempt) => ({
        attemptId: attempt.attemptId,
        title: attempt.examTitle,
        subject: attempt.subject,
        score: attempt.score,
        maxScore: attempt.maxScore,
        percent: attempt.percent,
        at: attempt.date,
      })),
      subjects,
      study: { ...study, targetMinutes: target },
      topics: {
        strong: analytics.topics
          .filter((topic) => topic.correctRate >= 0.7)
          .slice(0, 5)
          .map((topic) => topic.topic),
        weak: analytics.topics
          .filter((topic) => topic.correctRate < 0.5)
          .slice(0, 5)
          .map((topic) => topic.topic),
      },
      rank,
      generatedAt: new Date().toISOString(),
    };
  }
}
