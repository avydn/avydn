import {
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AuthGuard, AUTH_USER_KEY, type AuthUser } from '../../common/auth';
import { GetMyChildrenUseCase } from '../profile/application/get-my-children.use-case';
import { GetMyProfileUseCase } from '../profile/application/get-my-profile.use-case';
import { GetStudentSnapshotUseCase } from '../profile/application/get-student-snapshot.use-case';
import { GetStudyTargetUseCase } from '../profile/application/get-study-target.use-case';
import { ListCohortStudentIdsUseCase } from '../profile/application/list-cohort-student-ids.use-case';
import { ProfileFacade } from '../profile/application/profile.facade';
import { RequireLinkedChildUseCase } from '../profile/application/require-linked-child.use-case';
import { UpdateStudyTargetUseCase } from '../profile/application/update-study-target.use-case';
import { UpdateMyProfileUseCase } from '../profile/application/update-my-profile.use-case';
import { PROFILE_REPOSITORY } from '../profile/infrastructure/persistence/profile.repository';
import {
  InMemoryProfileRepository,
  makeParentUser,
  makeStudentUser,
} from '../profile/testing/in-memory-profile.repository';
import { CreateStudySessionUseCase } from './application/create-study-session.use-case';
import { CreateTaskUseCase } from './application/create-task.use-case';
import { DeleteStudySessionUseCase } from './application/delete-study-session.use-case';
import { DeleteTaskUseCase } from './application/delete-task.use-case';
import { GetStudyStatsUseCase } from './application/get-study-stats.use-case';
import { GetTaskCalendarUseCase } from './application/get-task-calendar.use-case';
import { GetTaskUseCase } from './application/get-task.use-case';
import { ListStudySessionsUseCase } from './application/list-study-sessions.use-case';
import { ListTasksUseCase } from './application/list-tasks.use-case';
import { UpdateStudySessionUseCase } from './application/update-study-session.use-case';
import { UpdateTaskUseCase } from './application/update-task.use-case';
import { WorkspaceFacade } from './application/workspace.facade';
import { STUDY_SESSION_REPOSITORY } from './infrastructure/persistence/study-session.repository';
import { TASK_REPOSITORY } from './infrastructure/persistence/task.repository';
import { InMemoryStudySessionRepository } from './testing/in-memory-study-session.repository';
import { InMemoryTaskRepository } from './testing/in-memory-task.repository';
import { WorkspaceController } from './workspace.controller';

class TestAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string };
      [AUTH_USER_KEY]?: AuthUser;
    }>();
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException();
    }
    const raw = header.slice('Bearer '.length).trim();
    const [id, role] = raw.split(':');
    if (!id || !role) throw new UnauthorizedException();
    request[AUTH_USER_KEY] = {
      id,
      role: role as AuthUser['role'],
      email: `${role}@novis.app`,
      status: 'active',
    };
    return true;
  }
}

const STUDENT_HEADER = 'Bearer 11111111-1111-1111-1111-111111111111:student';
const PARENT_HEADER = 'Bearer 22222222-2222-2222-2222-222222222222:parent';
const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const PARENT_ID = '22222222-2222-2222-2222-222222222222';

describe('WorkspaceController (http)', () => {
  let app: NestFastifyApplication;
  let profiles: InMemoryProfileRepository;

  beforeEach(async () => {
    profiles = new InMemoryProfileRepository();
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

    const moduleRef = await Test.createTestingModule({
      controllers: [WorkspaceController],
      providers: [
        { provide: TASK_REPOSITORY, useClass: InMemoryTaskRepository },
        {
          provide: STUDY_SESSION_REPOSITORY,
          useClass: InMemoryStudySessionRepository,
        },
        { provide: PROFILE_REPOSITORY, useValue: profiles },
        GetMyProfileUseCase,
        UpdateMyProfileUseCase,
        GetMyChildrenUseCase,
        GetStudentSnapshotUseCase,
        ListCohortStudentIdsUseCase,
        RequireLinkedChildUseCase,
        GetStudyTargetUseCase,
        UpdateStudyTargetUseCase,
        ProfileFacade,
        CreateTaskUseCase,
        ListTasksUseCase,
        GetTaskUseCase,
        UpdateTaskUseCase,
        DeleteTaskUseCase,
        GetTaskCalendarUseCase,
        CreateStudySessionUseCase,
        UpdateStudySessionUseCase,
        DeleteStudySessionUseCase,
        ListStudySessionsUseCase,
        GetStudyStatsUseCase,
        WorkspaceFacade,
      ],
    })
      .overrideGuard(AuthGuard)
      .useClass(TestAuthGuard)
      .compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /tasks requires auth', async () => {
    const response = await app.inject({ method: 'GET', url: '/tasks' });
    expect(response.statusCode).toBe(401);
  });

  it('creates, lists, updates, calendars, and deletes a student task', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/tasks',
      headers: { authorization: STUDENT_HEADER },
      payload: {
        title: 'مرور ریاضی',
        description: 'فصل تابع',
        subject: 'math',
        dueDate: '2026-08-20',
        estimatedMinutes: 45,
        priority: 'urgent',
        kind: 'study',
      },
    });
    expect(created.statusCode).toBe(201);
    const task = JSON.parse(created.payload) as { id: string; dueDate: string };
    expect(task.dueDate).toBe('2026-08-20');

    const listed = await app.inject({
      method: 'GET',
      url: '/tasks',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(listed.statusCode).toBe(200);
    const listBody = JSON.parse(listed.payload) as {
      items: { id: string }[];
      summary: { open: number };
    };
    expect(listBody.items).toHaveLength(1);
    expect(listBody.summary.open).toBe(1);

    const patched = await app.inject({
      method: 'PATCH',
      url: `/tasks/${task.id}`,
      headers: { authorization: STUDENT_HEADER },
      payload: { status: 'in_progress' },
    });
    expect(patched.statusCode).toBe(200);
    expect((JSON.parse(patched.payload) as { status: string }).status).toBe(
      'in_progress',
    );

    const calendar = await app.inject({
      method: 'GET',
      url: '/tasks/calendar?from=2026-08-19&to=2026-08-21',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(calendar.statusCode).toBe(200);
    const calendarBody = JSON.parse(calendar.payload) as {
      days: { date: string; tasks: unknown[] }[];
    };
    expect(calendarBody.days).toHaveLength(3);

    const removed = await app.inject({
      method: 'DELETE',
      url: `/tasks/${task.id}`,
      headers: { authorization: STUDENT_HEADER },
    });
    expect(removed.statusCode).toBe(204);
  });

  it('rejects parent create without a linked child', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/tasks',
      headers: { authorization: PARENT_HEADER },
      payload: {
        title: 'تکلیف',
        subject: 'math',
        dueDate: '2026-08-20',
        estimatedMinutes: 30,
        studentId: STUDENT_ID,
      },
    });
    expect(response.statusCode).toBe(404);
  });

  it('lets a linked parent manage the child task', async () => {
    await profiles.saveParentProfile({
      userId: PARENT_ID,
      fullName: 'سارا',
      phone: null,
      childStudentId: STUDENT_ID,
    });
    // #23: seeded links start pending; this test needs an approved link.
    const [link] = await profiles.listChildren(PARENT_ID);
    await profiles.approveParentLink(link.linkId, STUDENT_ID);

    const created = await app.inject({
      method: 'POST',
      url: '/tasks',
      headers: { authorization: PARENT_HEADER },
      payload: {
        title: 'تکلیف علوم',
        subject: 'science',
        dueDate: '2026-08-22',
        estimatedMinutes: 40,
        kind: 'homework',
        studentId: STUDENT_ID,
      },
    });
    expect(created.statusCode).toBe(201);

    const listed = await app.inject({
      method: 'GET',
      url: `/tasks?studentId=${STUDENT_ID}`,
      headers: { authorization: PARENT_HEADER },
    });
    expect(listed.statusCode).toBe(200);
    expect(
      (JSON.parse(listed.payload) as { items: unknown[] }).items,
    ).toHaveLength(1);
  });
});
