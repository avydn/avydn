import type { AuthUser } from '../../../common/auth';
import { GetMyChildrenUseCase } from '../../profile/application/get-my-children.use-case';
import { GetMyProfileUseCase } from '../../profile/application/get-my-profile.use-case';
import { GetStudentSnapshotUseCase } from '../../profile/application/get-student-snapshot.use-case';
import { GetStudyTargetUseCase } from '../../profile/application/get-study-target.use-case';
import { ListCohortStudentIdsUseCase } from '../../profile/application/list-cohort-student-ids.use-case';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { RequireLinkedChildUseCase } from '../../profile/application/require-linked-child.use-case';
import { UpdateStudyTargetUseCase } from '../../profile/application/update-study-target.use-case';
import { UpdateMyProfileUseCase } from '../../profile/application/update-my-profile.use-case';
import {
  InMemoryProfileRepository,
  makeParentUser,
  makeStudentUser,
} from '../../profile/testing/in-memory-profile.repository';
import { addDayKey } from '../domain/dates';
import type { StudySessionRecord } from '../domain/study-session';
import { InMemoryStudySessionRepository } from '../testing/in-memory-study-session.repository';
import { InMemoryTaskRepository } from '../testing/in-memory-task.repository';
import { CreateStudySessionUseCase } from './create-study-session.use-case';
import { CreateTaskUseCase } from './create-task.use-case';
import { DeleteStudySessionUseCase } from './delete-study-session.use-case';
import { DeleteTaskUseCase } from './delete-task.use-case';
import { GetStudyStatsUseCase } from './get-study-stats.use-case';
import { GetTaskCalendarUseCase } from './get-task-calendar.use-case';
import { GetTaskUseCase } from './get-task.use-case';
import { ListStudySessionsUseCase } from './list-study-sessions.use-case';
import { ListTasksUseCase } from './list-tasks.use-case';
import { UpdateStudySessionUseCase } from './update-study-session.use-case';
import { UpdateTaskUseCase } from './update-task.use-case';
import { WorkspaceFacade } from './workspace.facade';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const PARENT_ID = '22222222-2222-2222-2222-222222222222';
const OTHER_ID = '44444444-4444-4444-4444-444444444444';

function studentAuth(id = STUDENT_ID): AuthUser {
  return {
    id,
    role: 'student',
    email: 'student@novis.app',
    status: 'active',
  };
}

function parentAuth(): AuthUser {
  return {
    id: PARENT_ID,
    role: 'parent',
    email: 'parent@novis.app',
    status: 'active',
  };
}

function seedFamily(profiles: InMemoryProfileRepository): void {
  profiles.seed(
    makeStudentUser({
      status: 'active',
      student: {
        grade: 9,
        track: null,
        subjects: ['math'],
        inviteCode: 'NOVIS-9A2K',
        schoolName: null,
        birthYear: null,
        profileCompletedAt: new Date(),
      },
    }),
  );
  profiles.seed(makeParentUser({ status: 'active' }));
  profiles.seed(
    makeStudentUser({
      id: OTHER_ID,
      email: 'other@novis.app',
      status: 'active',
      student: {
        grade: 8,
        track: null,
        subjects: ['math'],
        inviteCode: 'NOVIS-OTHR',
        schoolName: null,
        birthYear: null,
        profileCompletedAt: new Date(),
      },
    }),
  );
}

function studySession(
  overrides: Pick<StudySessionRecord, 'id' | 'startedAt'> &
    Partial<StudySessionRecord>,
): StudySessionRecord {
  return {
    studentId: STUDENT_ID,
    subject: 'math',
    topic: null,
    taskId: null,
    endedAt: null,
    durationMinutes: 10,
    focusScore: null,
    source: 'manual',
    note: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function buildFacade(profiles = new InMemoryProfileRepository()) {
  const tasks = new InMemoryTaskRepository();
  const sessions = new InMemoryStudySessionRepository();
  const profileFacade = new ProfileFacade(
    new GetMyProfileUseCase(profiles),
    new UpdateMyProfileUseCase(profiles),
    new GetMyChildrenUseCase(profiles),
    new GetStudentSnapshotUseCase(profiles),
    new ListCohortStudentIdsUseCase(profiles),
    new RequireLinkedChildUseCase(profiles),
    new GetStudyTargetUseCase(profiles),
    new UpdateStudyTargetUseCase(profiles),
  );
  const facade = new WorkspaceFacade(
    new CreateTaskUseCase(tasks, profileFacade),
    new ListTasksUseCase(tasks, profileFacade),
    new GetTaskUseCase(tasks, profileFacade),
    new UpdateTaskUseCase(tasks, profileFacade),
    new DeleteTaskUseCase(tasks, profileFacade),
    new GetTaskCalendarUseCase(tasks, profileFacade),
    new CreateStudySessionUseCase(sessions, tasks),
    new UpdateStudySessionUseCase(sessions, tasks),
    new DeleteStudySessionUseCase(sessions),
    new ListStudySessionsUseCase(sessions),
    new GetStudyStatsUseCase(sessions, profileFacade),
    sessions,
  );
  return { facade, tasks, profiles, sessions };
}

describe('Workspace use cases', () => {
  let profiles: InMemoryProfileRepository;
  let facade: WorkspaceFacade;
  let sessions: InMemoryStudySessionRepository;

  beforeEach(() => {
    profiles = new InMemoryProfileRepository();
    seedFamily(profiles);
    ({ facade, sessions } = buildFacade(profiles));
  });

  it('lets a student create, list, complete, and delete a task', async () => {
    const created = await facade.createTask(studentAuth(), {
      title: 'تمرین فیزیک',
      description: 'مسائل صفحه ۴۰',
      subject: 'physics',
      dueDate: '2026-08-21',
      estimatedMinutes: 60,
      priority: 'important',
      kind: 'homework',
    });
    expect(created.studentId).toBe(STUDENT_ID);
    expect(created.status).toBe('todo');
    expect(created.priority).toBe('important');

    const listed = await facade.listTasks(studentAuth(), {});
    expect(listed.items).toHaveLength(1);
    expect(listed.summary.open).toBe(1);

    const done = await facade.updateTask(studentAuth(), created.id, {
      status: 'done',
    });
    expect(done.status).toBe('done');
    expect(done.completedAt).toBeTruthy();

    await facade.deleteTask(studentAuth(), created.id);
    const empty = await facade.listTasks(studentAuth(), {});
    expect(empty.items).toHaveLength(0);
  });

  it('lets a linked parent create and track a child task', async () => {
    await profiles.saveParentProfile({
      userId: PARENT_ID,
      fullName: 'سارا',
      phone: null,
      childStudentId: STUDENT_ID,
    });
    // #23: seeded links start pending; this test needs an approved link.
    const [link] = await profiles.listChildren(PARENT_ID);
    await profiles.approveParentLink(link.linkId, STUDENT_ID);

    const created = await facade.createTask(parentAuth(), {
      title: 'آزمون علوم',
      subject: 'science',
      dueDate: '2026-08-25',
      estimatedMinutes: 90,
      priority: 'urgent',
      kind: 'exam',
      studentId: STUDENT_ID,
    });
    expect(created.createdByUserId).toBe(PARENT_ID);
    expect(created.studentId).toBe(STUDENT_ID);

    const asParent = await facade.listTasks(parentAuth(), {
      studentId: STUDENT_ID,
    });
    expect(asParent.items[0]?.title).toBe('آزمون علوم');

    const asStudent = await facade.listTasks(studentAuth(), {});
    expect(asStudent.items).toHaveLength(1);
  });

  it('rejects a parent acting on an unlinked child', async () => {
    await expect(
      facade.createTask(parentAuth(), {
        title: 'تسک',
        subject: 'math',
        dueDate: '2026-08-20',
        estimatedMinutes: 30,
        studentId: STUDENT_ID,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('rejects a student creating a task for someone else', async () => {
    await expect(
      facade.createTask(studentAuth(), {
        title: 'تسک',
        subject: 'math',
        dueDate: '2026-08-20',
        estimatedMinutes: 30,
        studentId: OTHER_ID,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('builds a calendar with a day for each date in range', async () => {
    await facade.createTask(studentAuth(), {
      title: 'مرور',
      subject: 'math',
      dueDate: '2026-08-20',
      estimatedMinutes: 30,
    });
    const calendar = await facade.getCalendar(studentAuth(), {
      from: '2026-08-19',
      to: '2026-08-21',
    });
    expect(calendar.days).toHaveLength(3);
    expect(calendar.days[1]?.tasks).toHaveLength(1);
    expect(calendar.days[1]?.date).toBe('2026-08-20');
  });

  it('counts every active Tehran day beyond one page (#234)', async () => {
    // 60 sessions on 60 distinct days inside a single 62-day chunk: the old
    // page-1-only aggregation could only ever see 50 of them.
    for (let i = 0; i < 60; i += 1) {
      const day = addDayKey('2026-01-01', i);
      sessions.seed(
        studySession({
          id: `spread-${i}`,
          startedAt: new Date(`${day}T10:00:00+03:30`),
        }),
      );
    }
    // A second session on an already active day still counts once.
    sessions.seed(
      studySession({
        id: 'same-day',
        startedAt: new Date('2026-01-05T20:00:00+03:30'),
      }),
    );
    // 00:30 Tehran is 21:00 UTC the previous day; it belongs to 2026-03-02.
    sessions.seed(
      studySession({
        id: 'after-midnight',
        startedAt: new Date('2026-03-02T00:30:00+03:30'),
        durationMinutes: 5,
      }),
    );

    const result = await facade.getStudyRange(
      STUDENT_ID,
      '2026-01-01',
      '2026-03-03',
    );

    // 60 spread days + the Tehran day after midnight (duplicate day adds none).
    expect(result.activeDays).toBe(61);
    // totalMinutes is unchanged by the active-day fix: 60*10 + 10 + 5.
    expect(result.totalMinutes).toBe(615);
  });

  // #232: an edit form sends only one of durationMinutes/endedAt; the other
  // must be derived, not compared against the stored value.
  describe('study session time edits', () => {
    const START = '2026-12-08T10:00:00.000Z';

    it('updates duration only on a session that has an end time', async () => {
      const created = await facade.createStudySession(studentAuth(), {
        subject: 'math',
        startedAt: START,
        endedAt: '2026-12-08T10:30:00.000Z',
      });
      expect(created.session.endedAt).toEqual(
        new Date('2026-12-08T10:30:00.000Z'),
      );

      const updated = await facade.updateStudySession(
        studentAuth(),
        created.session.id,
        { durationMinutes: 45 },
      );
      expect(updated.session.durationMinutes).toBe(45);
      expect(updated.session.endedAt).toBeNull();
    });

    it('updates the end time only and derives the duration', async () => {
      const created = await facade.createStudySession(studentAuth(), {
        subject: 'math',
        startedAt: START,
        durationMinutes: 30,
      });
      expect(created.session.endedAt).toBeNull();

      const updated = await facade.updateStudySession(
        studentAuth(),
        created.session.id,
        { endedAt: '2026-12-08T11:00:00.000Z' },
      );
      expect(updated.session.endedAt).toEqual(
        new Date('2026-12-08T11:00:00.000Z'),
      );
      expect(updated.session.durationMinutes).toBe(60);
    });

    it('still rejects an inconsistent pair supplied together', async () => {
      const created = await facade.createStudySession(studentAuth(), {
        subject: 'math',
        startedAt: START,
        durationMinutes: 30,
      });

      await expect(
        facade.updateStudySession(studentAuth(), created.session.id, {
          endedAt: '2026-12-08T11:00:00.000Z',
          durationMinutes: 30,
        }),
      ).rejects.toMatchObject({ code: 'VALIDATION' });
    });
  });
});
