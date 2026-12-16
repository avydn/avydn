import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import {
  attemptPercent,
  tehranDayKey,
  topicRates,
  type TopicRateView,
} from '../domain/analytics';
import { round2 } from '../domain/scoring';
import { ExamDomainError } from '../domain/exam.errors';
import type { ExamRecord } from '../domain/exam';
import {
  EXAM_ATTEMPT_REPOSITORY,
  type ExamAttemptRepository,
} from '../infrastructure/persistence/exam-attempt.repository';
import {
  EXAM_REPOSITORY,
  type ExamRepository,
} from '../infrastructure/persistence/exam.repository';
import { assertAttemptViewer } from './assert-attempt-viewer';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function dayDistance(from: string, to: string): number {
  return Math.round(
    (new Date(`${to}T00:00:00.000Z`).getTime() -
      new Date(`${from}T00:00:00.000Z`).getTime()) /
      86_400_000,
  );
}

function readDay(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  if (
    !DAY_RE.test(value) ||
    Number.isNaN(Date.parse(`${value}T00:00:00.000Z`))
  ) {
    throw new ExamDomainError('VALIDATION', 'تاریخ معتبر نیست.');
  }
  return value;
}

@Injectable()
export class GetStudentExamAnalyticsUseCase {
  constructor(
    @Inject(EXAM_REPOSITORY) private readonly exams: ExamRepository,
    @Inject(EXAM_ATTEMPT_REPOSITORY)
    private readonly attempts: ExamAttemptRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(
    authUser: AuthUser,
    params: { studentId?: string; from?: string; to?: string },
  ) {
    const studentId = params.studentId ?? authUser.id;
    await assertAttemptViewer(authUser, studentId, this.profiles);

    const today = tehranDayKey(new Date());
    const to = readDay(params.to, today);
    const from = readDay(params.from, shiftDay(to, -89));
    if (dayDistance(from, to) < 0 || dayDistance(from, to) > 365) {
      throw new ExamDomainError(
        'VALIDATION',
        'بازه تاریخ معتبر نیست (حداکثر ۳۶۵ روز).',
      );
    }

    const all = await this.attempts.listForStudent(studentId);
    const inRange = all.filter((attempt) => {
      const day = tehranDayKey(attempt.startedAt);
      return day >= from && day <= to;
    });
    const submitted = inRange.filter(
      (attempt) => attempt.status !== 'in_progress',
    );

    // One batch query for every distinct exam in range (#28), replacing
    // the per-exam findById loop. Deleted exams stay absent from the map.
    const examById = new Map<string, ExamRecord>();
    const examIds = [...new Set(submitted.map((attempt) => attempt.examId))];
    if (examIds.length > 0) {
      for (const exam of await this.exams.findByIds(examIds)) {
        examById.set(exam.id, exam);
      }
    }

    // Same fallback everywhere so trend rows group with their subject row.
    const subjectOf = (examId: string): string =>
      examById.get(examId)?.subject ?? 'سایر';

    const trend = submitted
      .slice()
      .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())
      .map((attempt) => ({
        attemptId: attempt.id,
        examTitle: examById.get(attempt.examId)?.title ?? 'آزمون',
        subject: subjectOf(attempt.examId),
        date: tehranDayKey(attempt.startedAt),
        score: attempt.score ?? 0,
        maxScore: attempt.maxScore,
        percent: attemptPercent(attempt),
      }));

    const bySubject = new Map<string, { total: number; count: number }>();
    for (const attempt of submitted) {
      const subject = subjectOf(attempt.examId);
      const row = bySubject.get(subject) ?? { total: 0, count: 0 };
      row.total += attemptPercent(attempt);
      row.count += 1;
      bySubject.set(subject, row);
    }
    const subjects = [...bySubject.entries()]
      .sort(([a], [b]) => a.localeCompare(b, 'fa'))
      .map(([subject, row]) => ({
        subject,
        averagePercent: round2(row.total / row.count),
        attempts: row.count,
      }));

    const topics = new Map<string, TopicRateView>();
    for (const [examId, exam] of examById) {
      const attempts = submitted.filter((attempt) => attempt.examId === examId);
      for (const row of topicRates(exam.questions ?? [], attempts)) {
        const merged = topics.get(row.topic) ?? {
          topic: row.topic,
          correctRate: 0,
          answered: 0,
        };
        const total =
          merged.correctRate * merged.answered + row.correctRate * row.answered;
        merged.answered += row.answered;
        merged.correctRate =
          merged.answered > 0 ? round2(total / merged.answered) : 0;
        topics.set(row.topic, merged);
      }
    }

    const timed = submitted.filter(
      (attempt) => attempt.durationSeconds != null,
    );
    const timePerQuestion =
      timed.length > 0
        ? round2(
            timed.reduce((sum, attempt) => {
              const count = examById.get(attempt.examId)?.questionCount || 1;
              return sum + (attempt.durationSeconds ?? 0) / count;
            }, 0) / timed.length,
          )
        : 0;

    return {
      studentId,
      from,
      to,
      completedCount: submitted.length,
      attemptCount: inRange.length,
      averagePercent:
        submitted.length > 0
          ? round2(
              submitted.reduce(
                (sum, attempt) => sum + attemptPercent(attempt),
                0,
              ) / submitted.length,
            )
          : 0,
      trend,
      subjects,
      topics: [...topics.values()].sort((a, b) =>
        a.topic.localeCompare(b.topic, 'fa'),
      ),
      timePerQuestionSeconds: timePerQuestion,
      generatedAt: new Date().toISOString(),
    };
  }
}
