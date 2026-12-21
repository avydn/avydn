import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { addDayKey, tehranDayStart } from '../../domain/dates';
import type {
  StudySessionRecord,
  StudySessionSource,
} from '../../domain/study-session';
import type {
  CreateStudySessionRecordInput,
  ListStudySessionsQuery,
  ListStudySessionsResult,
  StudySessionRepository,
  UpdateStudySessionRecordInput,
} from './study-session.repository';

type StudySessionRow = {
  id: string;
  studentId: string;
  subject: string;
  topic: string | null;
  taskId: string | null;
  startedAt: Date;
  endedAt: Date | null;
  durationMinutes: number;
  focusScore: number | null;
  source: string;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
};

function startedAtFilter(
  from?: string,
  to?: string,
): { gte?: Date; lt?: Date } | undefined {
  if (!from && !to) return undefined;
  const filter: { gte?: Date; lt?: Date } = {};
  if (from) filter.gte = tehranDayStart(from);
  if (to) filter.lt = tehranDayStart(addDayKey(to, 1));
  return filter;
}

@Injectable()
export class PrismaStudySessionRepository implements StudySessionRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    input: CreateStudySessionRecordInput,
  ): Promise<StudySessionRecord> {
    const row = await this.prisma.studySession.create({
      data: {
        id: input.id,
        studentId: input.studentId,
        subject: input.subject,
        topic: input.topic,
        taskId: input.taskId,
        startedAt: input.startedAt,
        endedAt: input.endedAt,
        durationMinutes: input.durationMinutes,
        focusScore: input.focusScore,
        source: input.source,
        note: input.note,
      },
    });
    return this.map(row);
  }

  async findById(id: string): Promise<StudySessionRecord | null> {
    const row = await this.prisma.studySession.findUnique({ where: { id } });
    return row ? this.map(row) : null;
  }

  async list(query: ListStudySessionsQuery): Promise<ListStudySessionsResult> {
    const where = {
      studentId: query.studentId,
      subject: query.subject,
      startedAt: startedAtFilter(query.from, query.to),
    };
    const [rows, total, aggregate] = await Promise.all([
      this.prisma.studySession.findMany({
        where,
        orderBy: [{ startedAt: 'desc' }, { createdAt: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.studySession.count({ where }),
      this.prisma.studySession.aggregate({
        where,
        _sum: { durationMinutes: true },
      }),
    ]);
    return {
      items: rows.map((row) => this.map(row)),
      total,
      totalMinutes: aggregate._sum.durationMinutes ?? 0,
    };
  }

  async listRange(
    studentId: string,
    from: string,
    to: string,
  ): Promise<StudySessionRecord[]> {
    const rows = await this.prisma.studySession.findMany({
      where: { studentId, startedAt: startedAtFilter(from, to) },
      orderBy: { startedAt: 'asc' },
    });
    return rows.map((row) => this.map(row));
  }

  // #234: distinct Tehran days over the whole range in one query. Paging the
  // session list capped this at one page per chunk and keyed days in UTC, so
  // busy students were under-counted and 00:00-03:30 Tehran slid back a day.
  // started_at is a UTC timestamp without time zone, so the fixed +03:30
  // shift (Iran has had no DST since 2022) yields the Tehran calendar date.
  async countActiveDays(
    studentId: string,
    from: string,
    to: string,
  ): Promise<number> {
    const rows = await this.prisma.$queryRaw<Array<{ active_days: bigint }>>`
      SELECT COUNT(DISTINCT ("started_at" + interval '3 hours 30 minutes')::date) AS active_days
      FROM "study_sessions"
      WHERE "student_id" = CAST(${studentId} AS UUID)
        AND "started_at" >= ${tehranDayStart(from)}
        AND "started_at" < ${tehranDayStart(addDayKey(to, 1))}
    `;
    return Number(rows[0]?.active_days ?? 0);
  }

  async update(
    id: string,
    input: UpdateStudySessionRecordInput,
  ): Promise<StudySessionRecord> {
    const row = await this.prisma.studySession.update({
      where: { id },
      data: {
        subject: input.subject,
        topic: input.topic,
        taskId: input.taskId,
        startedAt: input.startedAt,
        endedAt: input.endedAt,
        durationMinutes: input.durationMinutes,
        focusScore: input.focusScore,
        source: input.source,
        note: input.note,
      },
    });
    return this.map(row);
  }

  async delete(id: string): Promise<void> {
    await this.prisma.studySession.delete({ where: { id } });
  }

  private map(row: StudySessionRow): StudySessionRecord {
    return {
      id: row.id,
      studentId: row.studentId,
      subject: row.subject,
      topic: row.topic,
      taskId: row.taskId,
      startedAt: row.startedAt,
      endedAt: row.endedAt,
      durationMinutes: row.durationMinutes,
      focusScore: row.focusScore,
      source: row.source as StudySessionSource,
      note: row.note,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
