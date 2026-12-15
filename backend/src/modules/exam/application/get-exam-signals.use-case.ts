import { Inject, Injectable } from '@nestjs/common';
import { ProfileFacade } from '../../profile/application/profile.facade';
import {
  attemptPercent,
  topicRates,
  type TopicRateView,
} from '../domain/analytics';
import type { ExamAttemptRecord } from '../domain/attempt';
import type { ExamRecord } from '../domain/exam';
import { ExamDomainError } from '../domain/exam.errors';
import { round2 } from '../domain/scoring';
import {
  EXAM_ATTEMPT_REPOSITORY,
  type ExamAttemptRepository,
} from '../infrastructure/persistence/exam-attempt.repository';
import {
  EXAM_REPOSITORY,
  type ExamRepository,
} from '../infrastructure/persistence/exam.repository';

export type StudentExamSignals = {
  attempts: number;
  averagePercent: number | null;
  lastScore: number | null;
  topicAccuracy: TopicRateView[];
};

export type LastExamScoreView = {
  attemptId: string;
  examTitle: string;
  score: number;
  maxScore: number;
  at: string;
};

export type NextExamView = {
  examId: string;
  title: string;
  subject: string;
  startsAt: null;
};

/** Cross-module read model: never exposes answers or keys. */
@Injectable()
export class GetExamSignalsUseCase {
  constructor(
    @Inject(EXAM_REPOSITORY) private readonly exams: ExamRepository,
    @Inject(EXAM_ATTEMPT_REPOSITORY)
    private readonly attempts: ExamAttemptRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  /** Internal read used to serialize an attempt the caller already owns. */
  async examById(examId: string): Promise<ExamRecord> {
    const exam = await this.exams.findById(examId);
    if (!exam) throw new ExamDomainError('NOT_FOUND', 'آزمون یافت نشد.');
    return exam;
  }

  async signals(studentId: string, since?: Date): Promise<StudentExamSignals> {
    const all = await this.attempts.listForStudent(studentId, since);
    const submitted = all.filter((attempt) => attempt.status !== 'in_progress');
    if (submitted.length === 0) {
      return {
        attempts: 0,
        averagePercent: null,
        lastScore: null,
        topicAccuracy: [],
      };
    }

    const examById = new Map<string, ExamRecord>();
    for (const attempt of submitted) {
      if (examById.has(attempt.examId)) continue;
      const exam = await this.exams.findById(attempt.examId);
      if (exam) examById.set(attempt.examId, exam);
    }

    const topics = new Map<string, TopicRateView>();
    for (const [examId, exam] of examById) {
      const attempts = submitted.filter((item) => item.examId === examId);
      for (const row of topicRates(exam.questions ?? [], attempts)) {
        const merged = topics.get(row.topic) ?? {
          topic: row.topic,
          correctRate: 0,
          answered: 0,
        };
        const weighted =
          merged.correctRate * merged.answered + row.correctRate * row.answered;
        merged.answered += row.answered;
        merged.correctRate =
          merged.answered > 0 ? round2(weighted / merged.answered) : 0;
        topics.set(row.topic, merged);
      }
    }

    return {
      attempts: submitted.length,
      averagePercent: round2(
        submitted.reduce((sum, attempt) => sum + attemptPercent(attempt), 0) /
          submitted.length,
      ),
      lastScore: submitted[0]?.score ?? null,
      topicAccuracy: [...topics.values()].sort((a, b) =>
        a.topic.localeCompare(b.topic, 'fa'),
      ),
    };
  }

  recent(studentId: string): Promise<ExamAttemptRecord[]> {
    return this.attempts.findRecentForStudent(studentId);
  }

  async availableForStudent(studentId: string): Promise<ExamRecord[]> {
    const snapshot = await this.profiles
      .studentSnapshot(studentId)
      .catch(() => null);
    return this.exams.listAvailableForStudent(
      studentId,
      snapshot?.grade ?? null,
    );
  }

  async lastScore(studentId: string): Promise<LastExamScoreView | null> {
    const recent = await this.attempts.findRecentForStudent(studentId);
    const submitted = recent.find(
      (attempt) => attempt.status !== 'in_progress' && attempt.submittedAt,
    );
    if (!submitted) return null;
    const exam = await this.exams.findById(submitted.examId);
    return {
      attemptId: submitted.id,
      examTitle: exam?.title ?? 'آزمون',
      score: submitted.score ?? 0,
      maxScore: submitted.maxScore,
      at: (submitted.submittedAt as Date).toISOString(),
    };
  }

  async nextExam(studentId: string): Promise<NextExamView | null> {
    const snapshot = await this.profiles
      .studentSnapshot(studentId)
      .catch(() => null);
    const candidates = await this.exams.listAvailableForStudent(
      studentId,
      snapshot?.grade ?? null,
    );
    const completed = new Set(
      (await this.attempts.listForStudent(studentId))
        .filter((attempt) => attempt.status !== 'in_progress')
        .map((attempt) => attempt.examId),
    );
    const next = candidates.find((exam) => !completed.has(exam.id));
    return next
      ? {
          examId: next.id,
          title: next.title,
          subject: next.subject,
          startsAt: null,
        }
      : null;
  }
}
