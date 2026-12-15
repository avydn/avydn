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
import { ProfileFacade } from './application/profile.facade';
import { GetMyChildrenUseCase } from './application/get-my-children.use-case';
import { GetMyProfileUseCase } from './application/get-my-profile.use-case';
import { GetStudentSnapshotUseCase } from './application/get-student-snapshot.use-case';
import { GetStudyTargetUseCase } from './application/get-study-target.use-case';
import { ListCohortStudentIdsUseCase } from './application/list-cohort-student-ids.use-case';
import { RequireLinkedChildUseCase } from './application/require-linked-child.use-case';
import { UpdateStudyTargetUseCase } from './application/update-study-target.use-case';
import { UpdateMyProfileUseCase } from './application/update-my-profile.use-case';
import { PROFILE_REPOSITORY } from './infrastructure/persistence/profile.repository';
import { ProfileController } from './profile.controller';
import {
  InMemoryProfileRepository,
  makeParentUser,
  makeStudentUser,
} from './testing/in-memory-profile.repository';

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

describe('ProfileController (http)', () => {
  let app: NestFastifyApplication;
  let repo: InMemoryProfileRepository;

  beforeEach(async () => {
    repo = new InMemoryProfileRepository();
    repo.seed(makeStudentUser());
    repo.seed(
      makeStudentUser({
        id: '33333333-3333-3333-3333-333333333333',
        email: 'ready@novis.app',
        fullName: 'آوا محمدی',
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
    repo.seed(makeParentUser());

    const moduleRef = await Test.createTestingModule({
      controllers: [ProfileController],
      providers: [
        { provide: PROFILE_REPOSITORY, useValue: repo },
        GetMyProfileUseCase,
        UpdateMyProfileUseCase,
        GetMyChildrenUseCase,
        GetStudentSnapshotUseCase,
        ListCohortStudentIdsUseCase,
        RequireLinkedChildUseCase,
        GetStudyTargetUseCase,
        UpdateStudyTargetUseCase,
        ProfileFacade,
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

  it('GET /me requires auth', async () => {
    const response = await app.inject({ method: 'GET', url: '/me' });
    expect(response.statusCode).toBe(401);
  });

  it('GET /me returns profile', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/me',
      headers: {
        authorization: 'Bearer 11111111-1111-1111-1111-111111111111:student',
      },
    });

    expect(response.statusCode).toBe(200);
    const me = JSON.parse(response.payload) as {
      id: string;
      role: string;
      student: { completed: boolean };
    };
    expect(me.id).toBe('11111111-1111-1111-1111-111111111111');
    expect(me.role).toBe('student');
    expect(me.student.completed).toBe(false);
  });

  it('PATCH /me completes student onboarding', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: '/me',
      headers: {
        authorization: 'Bearer 11111111-1111-1111-1111-111111111111:student',
      },
      payload: {
        fullName: 'آوا محمدی',
        phone: '09120000001',
        grade: 9,
        subjects: ['math', 'science'],
      },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.payload) as {
      student: { completed: boolean; inviteCode: string };
    };
    expect(body.student.completed).toBe(true);
    expect(body.student.inviteCode).toMatch(/^NOVIS-/);
  });

  it('PATCH /me links parent via invite code then lists children', async () => {
    const patch = await app.inject({
      method: 'PATCH',
      url: '/me',
      headers: {
        authorization: 'Bearer 22222222-2222-2222-2222-222222222222:parent',
      },
      payload: {
        fullName: 'سارا محمدی',
        childInviteCode: 'NOVIS-9A2K',
      },
    });
    expect(patch.statusCode).toBe(200);

    const children = await app.inject({
      method: 'GET',
      url: '/me/children',
      headers: {
        authorization: 'Bearer 22222222-2222-2222-2222-222222222222:parent',
      },
    });

    expect(children.statusCode).toBe(200);
    const list = JSON.parse(children.payload) as Array<{ inviteCode: string }>;
    expect(list).toHaveLength(1);
    expect(list[0]?.inviteCode).toBe('NOVIS-9A2K');
  });

  it('GET /me/children forbids students', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/me/children',
      headers: {
        authorization: 'Bearer 11111111-1111-1111-1111-111111111111:student',
      },
    });
    expect(response.statusCode).toBe(403);
  });

  it('PATCH /me returns 400 for invalid phone', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: '/me',
      headers: {
        authorization: 'Bearer 11111111-1111-1111-1111-111111111111:student',
      },
      payload: {
        fullName: 'آوا محمدی',
        phone: '9120000001',
        grade: 9,
        subjects: ['math'],
      },
    });

    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.payload)).toMatchObject({
      code: 'VALIDATION',
    });
  });

  it('PATCH /me returns 409 when phone is already taken', async () => {
    repo.seed(
      makeStudentUser({
        id: '55555555-5555-5555-5555-555555555555',
        email: 'taken@novis.app',
        phone: '09123334444',
      }),
    );

    const response = await app.inject({
      method: 'PATCH',
      url: '/me',
      headers: {
        authorization: 'Bearer 11111111-1111-1111-1111-111111111111:student',
      },
      payload: {
        fullName: 'آوا محمدی',
        phone: '09123334444',
        grade: 9,
        subjects: ['math'],
      },
    });

    expect(response.statusCode).toBe(409);
    expect(JSON.parse(response.payload)).toMatchObject({
      code: 'CONFLICT',
    });
  });
});
