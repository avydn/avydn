import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { addDayKey, tehranDayKey } from '../domain/dates';
import {
  buildStudyStats,
  isStudyRange,
  studyRangeBounds,
  type StudyRange,
  type StudyStats,
} from '../domain/study-stats';
import { WorkspaceDomainError } from '../domain/workspace.errors';
import {
  STUDY_SESSION_REPOSITORY,
  type StudySessionRepository,
} from '../infrastructure/persistence/study-session.repository';
import { assertStudyStudent } from './study-access';

/** Lookback used to compute a streak that may span past the selected range. */
const STREAK_LOOKBACK_DAYS = 365;

@Injectable()
export class GetStudyStatsUseCase {
  constructor(
    @Inject(STUDY_SESSION_REPOSITORY)
    private readonly sessions: StudySessionRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  execute(authUser: AuthUser, range: string = 'week'): Promise<StudyStats> {
    const studentId = assertStudyStudent(authUser);
    return this.forStudent(studentId, range);
  }

  async forStudent(
    studentId: string,
    rangeInput: string = 'week',
  ): Promise<StudyStats> {
    if (!isStudyRange(rangeInput)) {
      throw new WorkspaceDomainError(
        'VALIDATION',
        'بازه آمار باید هفتگی یا ماهانه باشد.',
      );
    }
    const range: StudyRange = rangeInput;
    const today = tehranDayKey();
    const { from, to } = studyRangeBounds(range, today);
    const [sessions, weeklyTargetMinutes] = await Promise.all([
      this.sessions.listRange(
        studentId,
        addDayKey(today, -STREAK_LOOKBACK_DAYS),
        today,
      ),
      this.profiles.getStudyTarget(studentId),
    ]);
    return buildStudyStats(sessions, {
      range,
      from,
      to,
      today,
      weeklyTargetMinutes,
    });
  }
}
