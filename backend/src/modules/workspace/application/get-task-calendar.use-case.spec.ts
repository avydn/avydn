import type { AuthUser } from '../../../common/auth';
import type { ProfileFacade } from '../../profile/application/profile.facade';
import { addDayKey } from '../domain/dates';
import { CALENDAR_RANGE_MAX_DAYS } from '../domain/task';
import * as tracking from '../domain/tracking';
import { InMemoryTaskRepository } from '../testing/in-memory-task.repository';
import { GetTaskCalendarUseCase } from './get-task-calendar.use-case';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';

function studentAuth(): AuthUser {
  return {
    id: STUDENT_ID,
    role: 'student',
    email: 'student@novis.app',
    status: 'active',
  };
}

// The student branch of resolveTaskStudentId never touches the profile facade.
const profiles = {} as unknown as ProfileFacade;

describe('GetTaskCalendarUseCase', () => {
  let tasks: InMemoryTaskRepository;
  let useCase: GetTaskCalendarUseCase;

  beforeEach(() => {
    tasks = new InMemoryTaskRepository();
    useCase = new GetTaskCalendarUseCase(tasks, profiles);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('rejects an extreme range fast without walking day by day', async () => {
    const buildSpy = jest.spyOn(tracking, 'buildCalendarDays');
    const listSpy = jest.spyOn(tasks, 'list');

    const startedAt = Date.now();
    await expect(
      useCase.execute(studentAuth(), { from: '0001-01-01', to: '9999-12-31' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    const elapsedMs = Date.now() - startedAt;

    // #230: the old day-by-day loop blocked ~6.5s on this range.
    expect(elapsedMs).toBeLessThan(100);
    expect(buildSpy).not.toHaveBeenCalled();
    expect(listSpy).not.toHaveBeenCalled();
  });

  it(`accepts a range of exactly ${CALENDAR_RANGE_MAX_DAYS} days`, async () => {
    const from = '2026-01-01';
    const to = addDayKey(from, CALENDAR_RANGE_MAX_DAYS - 1);

    const calendar = await useCase.execute(studentAuth(), { from, to });

    expect(calendar.days).toHaveLength(CALENDAR_RANGE_MAX_DAYS);
    expect(calendar.days[0]?.date).toBe(from);
    expect(calendar.days.at(-1)?.date).toBe(to);
  });

  it(`rejects a range of ${CALENDAR_RANGE_MAX_DAYS + 1} days`, async () => {
    const from = '2026-01-01';
    const to = addDayKey(from, CALENDAR_RANGE_MAX_DAYS);
    const buildSpy = jest.spyOn(tracking, 'buildCalendarDays');

    await expect(
      useCase.execute(studentAuth(), { from, to }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(buildSpy).not.toHaveBeenCalled();
  });

  it('rejects invalid day keys', async () => {
    await expect(
      useCase.execute(studentAuth(), { from: '2026-13-01', to: '2026-12-31' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('rejects a reversed range', async () => {
    await expect(
      useCase.execute(studentAuth(), { from: '2026-02-01', to: '2026-01-01' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
