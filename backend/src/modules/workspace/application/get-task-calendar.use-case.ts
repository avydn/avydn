import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { CALENDAR_RANGE_MAX_DAYS } from '../domain/task';
import { WorkspaceDomainError } from '../domain/workspace.errors';
import {
  dayKeyToDate,
  endOfGregorianMonth,
  isDayKey,
  startOfGregorianMonth,
  tehranDayKey,
} from '../domain/dates';
import {
  buildCalendarDays,
  buildTaskSummary,
  type CalendarDay,
  type TaskSummary,
} from '../domain/tracking';
import {
  TASK_REPOSITORY,
  type TaskRepository,
} from '../infrastructure/persistence/task.repository';
import { resolveTaskStudentId } from './resolve-student';

export type TaskCalendarResult = {
  studentId: string;
  from: string;
  to: string;
  today: string;
  days: CalendarDay[];
  summary: TaskSummary;
};

@Injectable()
export class GetTaskCalendarUseCase {
  constructor(
    @Inject(TASK_REPOSITORY)
    private readonly tasks: TaskRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(
    authUser: AuthUser,
    query: { studentId?: string; from?: string; to?: string },
    now = new Date(),
  ): Promise<TaskCalendarResult> {
    const studentId = await resolveTaskStudentId(
      this.profiles,
      authUser,
      query.studentId,
    );
    const today = tehranDayKey(now);
    const from = query.from ?? startOfGregorianMonth(today);
    const to = query.to ?? endOfGregorianMonth(today);

    if (!isDayKey(from) || !isDayKey(to)) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        'بازه تقویم باید به‌صورت YYYY-MM-DD باشد.',
      );
    }
    if (from > to) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        'تاریخ شروع تقویم نمی‌تواند بعد از پایان باشد.',
      );
    }
    const span = eachDayCount(from, to);
    if (span > CALENDAR_RANGE_MAX_DAYS) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        `بازه تقویم حداکثر ${CALENDAR_RANGE_MAX_DAYS} روز است.`,
      );
    }

    const [inRange, all] = await Promise.all([
      this.tasks.list({ studentId, from, to }),
      this.tasks.list({ studentId }),
    ]);

    return {
      studentId,
      from,
      to,
      today,
      days: buildCalendarDays(inRange, from, to, now),
      summary: buildTaskSummary(all, now),
    };
  }
}

const MS_PER_DAY = 86_400_000;

function eachDayCount(from: string, to: string): number {
  const spanMs = dayKeyToDate(to).getTime() - dayKeyToDate(from).getTime();
  return Math.round(spanMs / MS_PER_DAY) + 1;
}
