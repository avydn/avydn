import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ExamFacade } from '../../exam/application/exam.facade';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { WorkspaceFacade } from '../../workspace/application/workspace.facade';
import { addDayKey, tehranDayKey } from '../../workspace/domain/dates';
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

    const to = period.to ?? tehranDayKey();
    const from = period.from ?? addDayKey(to, -89);
    if (from > to || from.length !== 10 || to.length !== 10) {
      throw new AnalyticsDomainError('VALIDATION', 'بازه تاریخ نامعتبر است.');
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
