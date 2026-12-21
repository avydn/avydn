import type {
  StudySessionRecord,
  StudySessionSource,
  ValidatedStudySession,
} from '../../domain/study-session';

export const STUDY_SESSION_REPOSITORY = Symbol('STUDY_SESSION_REPOSITORY');

export type CreateStudySessionRecordInput = ValidatedStudySession & {
  id: string;
  studentId: string;
  source: StudySessionSource;
};

export type UpdateStudySessionRecordInput = ValidatedStudySession;

export type ListStudySessionsQuery = {
  studentId: string;
  from?: string;
  to?: string;
  subject?: string;
  page: number;
  pageSize: number;
};

export type ListStudySessionsResult = {
  items: StudySessionRecord[];
  total: number;
  totalMinutes: number;
};

export interface StudySessionRepository {
  create(input: CreateStudySessionRecordInput): Promise<StudySessionRecord>;
  findById(id: string): Promise<StudySessionRecord | null>;
  list(query: ListStudySessionsQuery): Promise<ListStudySessionsResult>;
  /** Every session whose Tehran day falls inside [from, to], unpaginated. */
  listRange(
    studentId: string,
    from: string,
    to: string,
  ): Promise<StudySessionRecord[]>;
  /** Distinct Tehran calendar days with at least one session in [from, to]. */
  countActiveDays(studentId: string, from: string, to: string): Promise<number>;
  update(
    id: string,
    input: UpdateStudySessionRecordInput,
  ): Promise<StudySessionRecord>;
  delete(id: string): Promise<void>;
}
