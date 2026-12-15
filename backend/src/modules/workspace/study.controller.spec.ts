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
import { UpdateMyProfileUseCase } from '../profile/application/update-my-profile.use-case';
import { UpdateStudyTargetUseCase } from '../profile/application/update-study-target.use-case';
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
import { StudyController } from './study.controller';
import { InMemoryStudySessionRepository } from './testing/in-memory-study-session.repository';
import { InMemoryTaskRepository } from './testing/in-memory-task.repository';

class TestAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string };
      [AUTH_USER_KEY]?: AuthUser;
    }>();
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException();
    const [id, role] = header.slice(7).trim().split(':');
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

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const OTHER_STUDENT_ID = '33333333-3333-3333-3333-333333333333';
const STUDENT_HEADER = `Bearer ${STUDENT_ID}:student`;
const OTHER_HEADER = `Bearer ${OTHER_STUDENT_ID}:student`;
const PARENT_HEADER = 'Bearer 22222222-2222-2222-2222-222222222222:parent';

describe('StudyController (http)', () => {
  let app: NestFastifyApplication;
  let sessions: InMemoryStudySessionRepository;

  beforeEach(async () => {
    const profiles = new InMemoryProfileRepository();
    profiles.seed(makeStudentUser({ status: 'active' }));
    profiles.seed(makeStudentUser({ id: OTHER_STUDENT_ID, status: 'active' }));
    profiles.seed(makeParentUser({ status: 'active' }));
    sessions = new InMemoryStudySessionRepository();

    const moduleRef = await Test.createTestingModule({
      controllers: [StudyController],
      providers: [
        { provide: PROFILE_REPOSITORY, useValue: profiles },
        { provide: STUDY_SESSION_REPOSITORY, useValue: sessions },
        { provide: TASK_REPOSITORY, useClass: InMemoryTaskRepository },
        GetMyProfileUseCase,
        UpdateMyProfileUseCase,
        GetMyChildrenUseCase,
        GetStudentSnapshotUseCase,
        ListCohortStudentIdsUseCase,
        RequireLinkedChildUseCase,
        GetStudyTargetUseCase,
        UpdateStudyTargetUseCase,
        ProfileFacade,
        CreateStudySessionUseCase,
        UpdateStudySessionUseCase,
        DeleteStudySessionUseCase,
        ListStudySessionsUseCase,
        GetStudyStatsUseCase,
        CreateTaskUseCase,
        ListTasksUseCase,
        GetTaskUseCase,
        UpdateTaskUseCase,
        DeleteTaskUseCase,
        GetTaskCalendarUseCase,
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

  function create(payload: Record<string, unknown>, token = STUDENT_HEADER) {
    return app.inject({
      method: 'POST',
      url: '/study/sessions',
      headers: { authorization: token },
      payload,
    });
  }

  it('requires authentication', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/study/sessions',
    });
    expect(response.statusCode).toBe(401);
  });

  it('creates, lists, updates and deletes a manual session', async () => {
    const startedAt = new Date().toISOString();
    const created = await create({
      subject: 'math',
      topic: 'معادله',
      startedAt,
      durationMinutes: 45,
      focusScore: 4,
      source: 'manual',
    });
    expect(created.statusCode).toBe(201);
    const body = JSON.parse(created.payload) as {
      session: { id: string; durationMinutes: number; studentId: string };
      overlapWarning: boolean;
    };
    expect(body.session.studentId).toBe(STUDENT_ID);
    expect(body.session.durationMinutes).toBe(45);
    expect(body.overlapWarning).toBe(false);

    const listed = await app.inject({
      method: 'GET',
      url: '/study/sessions',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(listed.statusCode).toBe(200);
    const list = JSON.parse(listed.payload) as {
      items: { id: string }[];
      totalMinutes: number;
    };
    expect(list.items).toHaveLength(1);
    expect(list.totalMinutes).toBe(45);

    const patched = await app.inject({
      method: 'PATCH',
      url: `/study/sessions/${body.session.id}`,
      headers: { authorization: STUDENT_HEADER },
      payload: { durationMinutes: 60, note: 'مرور' },
    });
    expect(patched.statusCode).toBe(200);
    expect(
      (JSON.parse(patched.payload) as { session: { durationMinutes: number } })
        .session.durationMinutes,
    ).toBe(60);

    const removed = await app.inject({
      method: 'DELETE',
      url: `/study/sessions/${body.session.id}`,
      headers: { authorization: STUDENT_HEADER },
    });
    expect(removed.statusCode).toBe(204);

    const empty = await app.inject({
      method: 'GET',
      url: '/study/sessions',
      headers: { authorization: STUDENT_HEADER },
    });
    expect((JSON.parse(empty.payload) as { total: number }).total).toBe(0);
  });

  it('flags overlapping sessions instead of rejecting them', async () => {
    const startedAt = new Date().toISOString();
    await create({
      subject: 'math',
      startedAt,
      durationMinutes: 60,
    });
    const overlapping = await create({
      subject: 'physics',
      startedAt,
      durationMinutes: 30,
    });
    expect(overlapping.statusCode).toBe(201);
    expect(
      (JSON.parse(overlapping.payload) as { overlapWarning: boolean })
        .overlapWarning,
    ).toBe(true);
  });

  it('denies another student and a parent', async () => {
    const created = await create({
      subject: 'math',
      startedAt: new Date().toISOString(),
      durationMinutes: 30,
    });
    const id = (JSON.parse(created.payload) as { session: { id: string } })
      .session.id;

    const foreign = await app.inject({
      method: 'DELETE',
      url: `/study/sessions/${id}`,
      headers: { authorization: OTHER_HEADER },
    });
    expect(foreign.statusCode).toBe(404);
    expect(JSON.parse(foreign.payload)).toMatchObject({ code: 'NOT_FOUND' });

    const parent = await app.inject({
      method: 'GET',
      url: '/study/sessions',
      headers: { authorization: PARENT_HEADER },
    });
    expect(parent.statusCode).toBe(403);
  });

  it('validates payloads, unknown fields and range caps', async () => {
    const bad = await create({
      subject: 'math',
      startedAt: new Date().toISOString(),
      durationMinutes: 0,
    });
    expect(bad.statusCode).toBe(400);

    const unknown = await create({
      subject: 'math',
      startedAt: new Date().toISOString(),
      durationMinutes: 10,
      surprise: true,
    });
    expect(unknown.statusCode).toBe(400);

    const tooWide = await app.inject({
      method: 'GET',
      url: '/study/sessions?from=2026-01-01&to=2026-12-31',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(tooWide.statusCode).toBe(400);

    const badRange = await app.inject({
      method: 'GET',
      url: '/study/stats?range=year',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(badRange.statusCode).toBe(400);
  });

  it('returns study stats including today and the weekly target', async () => {
    await new UpdateStudyTargetUseCase(
      app.get<InMemoryProfileRepository>(PROFILE_REPOSITORY),
    ).execute(
      { id: STUDENT_ID, role: 'student', email: null, status: 'active' },
      700,
    );
    await create({
      subject: 'math',
      startedAt: new Date().toISOString(),
      durationMinutes: 30,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/study/stats?range=week',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(response.statusCode).toBe(200);
    const stats = JSON.parse(response.payload) as {
      range: string;
      totalMinutes: number;
      todayMinutes: number;
      targetMinutes: number;
      daily: { date: string; minutes: number }[];
      streakDays: number;
    };
    expect(stats.range).toBe('week');
    expect(stats.totalMinutes).toBe(30);
    expect(stats.todayMinutes).toBe(30);
    expect(stats.targetMinutes).toBe(700);
    expect(stats.daily).toHaveLength(7);
    expect(stats.streakDays).toBe(1);
  });
});
