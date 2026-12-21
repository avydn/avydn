import { tehranDayKey } from '../domain/dates';
import type { StudySessionRecord } from '../domain/study-session';
import type {
  CreateStudySessionRecordInput,
  ListStudySessionsQuery,
  ListStudySessionsResult,
  StudySessionRepository,
  UpdateStudySessionRecordInput,
} from '../infrastructure/persistence/study-session.repository';

/** In-memory StudySessionRepository for unit tests. */
export class InMemoryStudySessionRepository implements StudySessionRepository {
  private readonly rows = new Map<string, StudySessionRecord>();

  seed(session: StudySessionRecord): void {
    this.rows.set(session.id, structuredClone(session));
  }

  create(input: CreateStudySessionRecordInput): Promise<StudySessionRecord> {
    const now = new Date();
    const row: StudySessionRecord = {
      ...structuredClone(input),
      createdAt: now,
      updatedAt: now,
    };
    this.rows.set(row.id, row);
    return Promise.resolve(structuredClone(row));
  }

  findById(id: string): Promise<StudySessionRecord | null> {
    const row = this.rows.get(id);
    return Promise.resolve(row ? structuredClone(row) : null);
  }

  list(query: ListStudySessionsQuery): Promise<ListStudySessionsResult> {
    const all = [...this.rows.values()]
      .filter((row) => row.studentId === query.studentId)
      .filter((row) => !query.subject || row.subject === query.subject)
      .filter((row) => {
        const day = tehranDayKey(row.startedAt);
        return (
          (!query.from || day >= query.from) && (!query.to || day <= query.to)
        );
      })
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
    const start = (query.page - 1) * query.pageSize;
    return Promise.resolve({
      items: all
        .slice(start, start + query.pageSize)
        .map((row) => structuredClone(row)),
      total: all.length,
      totalMinutes: all.reduce((sum, row) => sum + row.durationMinutes, 0),
    });
  }

  listRange(
    studentId: string,
    from: string,
    to: string,
  ): Promise<StudySessionRecord[]> {
    return this.list({
      studentId,
      from,
      to,
      page: 1,
      pageSize: Number.MAX_SAFE_INTEGER,
    }).then((result) => result.items);
  }

  countActiveDays(
    studentId: string,
    from: string,
    to: string,
  ): Promise<number> {
    const days = new Set(
      [...this.rows.values()]
        .filter((row) => row.studentId === studentId)
        .map((row) => tehranDayKey(row.startedAt))
        .filter((day) => day >= from && day <= to),
    );
    return Promise.resolve(days.size);
  }

  update(
    id: string,
    input: UpdateStudySessionRecordInput,
  ): Promise<StudySessionRecord> {
    const row = this.rows.get(id);
    if (!row) throw new Error(`missing study session ${id}`);
    const next: StudySessionRecord = {
      ...row,
      ...structuredClone(input),
      updatedAt: new Date(),
    };
    this.rows.set(id, next);
    return Promise.resolve(structuredClone(next));
  }

  delete(id: string): Promise<void> {
    this.rows.delete(id);
    return Promise.resolve();
  }
}
