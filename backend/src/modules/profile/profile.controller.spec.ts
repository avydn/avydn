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
import { ApproveParentLinkUseCase } from './application/approve-parent-link.use-case';
import { GetMyChildrenUseCase } from './application/get-my-children.use-case';
import { GetMyProfileUseCase } from './application/get-my-profile.use-case';
import { GetStudentSnapshotUseCase } from './application/get-student-snapshot.use-case';
import { GetStudyTargetUseCase } from './application/get-study-target.use-case';
import { ListCohortStudentIdsUseCase } from './application/list-cohort-student-ids.use-case';
import { ListPendingParentLinksUseCase } from './application/list-pending-parent-links.use-case';
import { RequireLinkedChildUseCase } from './application/require-linked-child.use-case';
import { UpdateStudyTargetUseCase } from './application/update-study-target.use-case';
import { UpdateMyProfileUseCase } from './application/update-my-profile.use-case';
import { InMemoryInviteAttemptStore } from './infrastructure/invite-attempts/in-memory-invite-attempt-store';
import { INVITE_ATTEMPT_STORE } from './infrastructure/invite-attempts/invite-attempt-store';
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
    repo.seed(
      makeStudentUser({
        id: '66666666-6666-6666-6666-666666666666',
        email: 'eight@novis.app',
        fullName: 'دانش‌آموز هشت‌نویسه‌ای',
        status: 'active',
        student: {
          grade: 9,
          track: null,
          subjects: ['math'],
          inviteCode: 'NOVIS-9A2K4B8C',
          schoolName: null,
          birthYear: null,
          profileCompletedAt: new Date(),
        },
      }),
    );

    const moduleRef = await Test.createTestingModule({
      controllers: [ProfileController],
      providers: [
        { provide: PROFILE_REPOSITORY, useValue: repo },
        {
          provide: INVITE_ATTEMPT_STORE,
          useValue: new InMemoryInviteAttemptStore(),
        },
        GetMyProfileUseCase,
        UpdateMyProfileUseCase,
        GetMyChildrenUseCase,
        GetStudentSnapshotUseCase,
        ListCohortStudentIdsUseCase,
        RequireLinkedChildUseCase,
        GetStudyTargetUseCase,
        UpdateStudyTargetUseCase,
        ApproveParentLinkUseCase,
        ListPendingParentLinksUseCase,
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
    const list = JSON.parse(children.payload) as Array<{
      inviteCode: string;
      linkId: string;
      verifiedAt: string | null;
    }>;
    expect(list).toHaveLength(1);
    expect(list[0]?.inviteCode).toBe('NOVIS-9A2K');
    // #23: the new link is pending until the student approves it.
    expect(list[0]?.verifiedAt).toBeNull();
    expect(list[0]?.linkId).toBeTruthy();
  });

  it('student approves a parent link made with an 8-character code (#23)', async () => {
    const patch = await app.inject({
      method: 'PATCH',
      url: '/me',
      headers: {
        authorization: 'Bearer 22222222-2222-2222-2222-222222222222:parent',
      },
      payload: {
        fullName: 'سارا محمدی',
        childInviteCode: 'NOVIS-9A2K4B8C',
      },
    });
    expect(patch.statusCode).toBe(200);

    const requests = await app.inject({
      method: 'GET',
      url: '/me/parent-requests',
      headers: {
        authorization: 'Bearer 66666666-6666-6666-6666-666666666666:student',
      },
    });
    expect(requests.statusCode).toBe(200);
    const pending = JSON.parse(requests.payload) as Array<{
      linkId: string;
      parentId: string;
    }>;
    expect(pending).toHaveLength(1);
    expect(pending[0]?.parentId).toBe('22222222-2222-2222-2222-222222222222');
    const linkId = pending[0].linkId;

    // Neither the parent nor another student may approve the link.
    const byParent = await app.inject({
      method: 'POST',
      url: `/me/children/${linkId}/approve`,
      headers: {
        authorization: 'Bearer 22222222-2222-2222-2222-222222222222:parent',
      },
    });
    expect(byParent.statusCode).toBe(403);

    const byOtherStudent = await app.inject({
      method: 'POST',
      url: `/me/children/${linkId}/approve`,
      headers: {
        authorization: 'Bearer 11111111-1111-1111-1111-111111111111:student',
      },
    });
    expect(byOtherStudent.statusCode).toBe(404);

    const approved = await app.inject({
      method: 'POST',
      url: `/me/children/${linkId}/approve`,
      headers: {
        authorization: 'Bearer 66666666-6666-6666-6666-666666666666:student',
      },
    });
    expect(approved.statusCode).toBe(200);
    expect(JSON.parse(approved.payload)).toMatchObject({
      linkId,
      id: '66666666-6666-6666-6666-666666666666',
    });
    expect(
      (JSON.parse(approved.payload) as { verifiedAt: string }).verifiedAt,
    ).toBeTruthy();

    const afterApproval = await app.inject({
      method: 'GET',
      url: '/me/parent-requests',
      headers: {
        authorization: 'Bearer 66666666-6666-6666-6666-666666666666:student',
      },
    });
    expect(JSON.parse(afterApproval.payload)).toEqual([]);
  });

  it('locks invite guessing after 5 failures with 429 TOO_MANY_ATTEMPTS (#23)', async () => {
    const headers = {
      authorization: 'Bearer 22222222-2222-2222-2222-222222222222:parent',
    };
    for (let i = 0; i < 5; i += 1) {
      const response = await app.inject({
        method: 'PATCH',
        url: '/me',
        headers,
        payload: {
          fullName: 'سارا محمدی',
          childInviteCode: 'NOVIS-ZZZZZZZZ',
        },
      });
      expect(response.statusCode).toBe(404);
      expect(JSON.parse(response.payload)).toMatchObject({
        code: 'INVITE_NOT_FOUND',
      });
    }

    const sixth = await app.inject({
      method: 'PATCH',
      url: '/me',
      headers,
      payload: {
        fullName: 'سارا محمدی',
        childInviteCode: 'NOVIS-9A2K4B8C',
      },
    });
    expect(sixth.statusCode).toBe(429);
    expect(JSON.parse(sixth.payload)).toMatchObject({
      code: 'TOO_MANY_ATTEMPTS',
    });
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
