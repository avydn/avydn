import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { isSubjectId } from '../../ai-tutor/domain/subjects';
import {
  addDayKey,
  dayKeyToDate,
  isDayKey,
  tehranDayKey,
} from '../domain/dates';
import {
  SESSION_RANGE_DEFAULT_DAYS,
  SESSION_RANGE_MAX_DAYS,
  type StudySessionRecord,
} from '../domain/study-session';
import { WorkspaceDomainError } from '../domain/workspace.errors';
import {
  STUDY_SESSION_REPOSITORY,
  type StudySessionRepository,
} from '../infrastructure/persistence/study-session.repository';
import { assertStudyStudent } from './study-access';

export type ListStudySessionsResult = {
  studentId: string;
  from: string;
  to: string;
  page: number;
  pageSize: number;
  items: StudySessionRecord[];
  total: number;
  totalMinutes: number;
};

export type ListStudySessionsQuery = {
  from?: string;
  to?: string;
  subject?: string;
  page?: number;
  pageSize?: number;
};

export const STUDY_PAGE_SIZE_MAX = 50;

@Injectable()
export class ListStudySessionsUseCase {
  constructor(
    @Inject(STUDY_SESSION_REPOSITORY)
    private readonly sessions: StudySessionRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    query: ListStudySessionsQuery,
  ): Promise<ListStudySessionsResult> {
    const studentId = assertStudyStudent(authUser);
    const to = query.to ?? tehranDayKey();
    const from = query.from ?? addDayKey(to, -(SESSION_RANGE_DEFAULT_DAYS - 1));

    if (!isDayKey(from) || !isDayKey(to)) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        'بازه تاریخ باید به‌صورت YYYY-MM-DD باشد.',
      );
    }
    if (from > to) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        'تاریخ شروع نباید بعد از تاریخ پایان باشد.',
      );
    }
    const rangeDays =
      Math.round(
        (dayKeyToDate(to).getTime() - dayKeyToDate(from).getTime()) /
          86_400_000,
      ) + 1;
    if (rangeDays > SESSION_RANGE_MAX_DAYS) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        `بازه گزارش حداکثر ${SESSION_RANGE_MAX_DAYS} روز است.`,
      );
    }
    if (query.subject && !isSubjectId(query.subject)) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        'درس انتخاب‌شده معتبر نیست.',
      );
    }

    const page = Math.max(1, Math.trunc(query.page ?? 1));
    const pageSize = Math.min(
      STUDY_PAGE_SIZE_MAX,
      Math.max(1, Math.trunc(query.pageSize ?? 20)),
    );

    const result = await this.sessions.list({
      studentId,
      from,
      to,
      subject: query.subject,
      page,
      pageSize,
    });

    return { studentId, from, to, page, pageSize, ...result };
  }
}
