import type {
  StudyPlanItemInput,
  StudyPlanOrigin,
  StudyPlanRecord,
  StudyPlanStatus,
} from '../../domain/study-plan';
import type { CreateTaskRecordInput } from './task.repository';

export const STUDY_PLAN_REPOSITORY = Symbol('STUDY_PLAN_REPOSITORY');

export type NewStudyPlan = {
  id: string;
  studentId: string;
  title: string;
  weekStart: string;
  origin: StudyPlanOrigin;
  rationale: string | null;
  modelMeta: Record<string, unknown> | null;
  items: StudyPlanItemInput[];
};

export type StudyPlanDraftPatch = {
  title?: string;
  rationale?: string | null;
  items: StudyPlanItemInput[];
};

export interface StudyPlanRepository {
  createDraft(input: NewStudyPlan): Promise<StudyPlanRecord>;
  findByIdForStudent(
    id: string,
    studentId: string,
  ): Promise<StudyPlanRecord | null>;
  list(studentId: string, status?: StudyPlanStatus): Promise<StudyPlanRecord[]>;
  updateDraft(id: string, patch: StudyPlanDraftPatch): Promise<StudyPlanRecord>;
  apply(
    id: string,
    studentId: string,
    tasks: CreateTaskRecordInput[],
  ): Promise<StudyPlanRecord>;
  archiveActive(studentId: string, weekStart: string): Promise<void>;
  delete(id: string): Promise<boolean>;
  findActiveForWeek(
    studentId: string,
    weekStart: string,
  ): Promise<StudyPlanRecord | null>;
}
