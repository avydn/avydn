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
import { AiTutorFacade } from '../ai-tutor/application/ai-tutor.facade';
import { CreateConversationUseCase } from '../ai-tutor/application/create-conversation.use-case';
import { DeleteConversationUseCase } from '../ai-tutor/application/delete-conversation.use-case';
import { GetConversationUseCase } from '../ai-tutor/application/get-conversation.use-case';
import { GetDailyUsageUseCase } from '../ai-tutor/application/get-daily-usage.use-case';
import { GetProgressSignalsUseCase } from '../ai-tutor/application/get-progress-signals.use-case';
import { ListConversationsUseCase } from '../ai-tutor/application/list-conversations.use-case';
import { SendMessageUseCase } from '../ai-tutor/application/send-message.use-case';
import { UploadAttachmentUseCase } from '../ai-tutor/application/upload-attachment.use-case';
import { LLM_PROVIDER } from '../ai-tutor/infrastructure/llm/llm.provider';
import { OCR_PROVIDER } from '../ai-tutor/infrastructure/ocr/ocr.provider';
import { CONVERSATION_REPOSITORY } from '../ai-tutor/infrastructure/persistence/conversation.repository';
import { FakeLlmProvider } from '../ai-tutor/testing/fake-llm.provider';
import { FakeOcrProvider } from '../ai-tutor/testing/fake-ocr.provider';
import { BillingFacade } from '../billing/application/billing.facade';
import { FakeBillingFacade } from '../billing/testing/fake-billing.facade';
import { ExamFacade } from '../exam/application/exam.facade';
import { InMemoryConversationRepository } from '../ai-tutor/testing/in-memory-conversation.repository';
import { MediaFacade } from '../media/application/media.facade';
import { OBJECT_STORAGE } from '../media/infrastructure/object-storage';
import { InMemoryObjectStorage } from '../media/testing/in-memory-object-storage';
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
import { AnalyticsFacade } from './application/analytics.facade';
import { AssembleProgressUseCase } from './application/assemble-progress.use-case';
import { GetDashboardPrefsUseCase } from './application/get-dashboard-prefs.use-case';
import { GetDesktopUseCase } from './application/get-desktop.use-case';
import { GetParentDashboardUseCase } from './application/get-parent-dashboard.use-case';
import { GetStudentDashboardUseCase } from './application/get-student-dashboard.use-case';
import { GetWeeklyReportPdfUseCase } from './application/get-weekly-report-pdf.use-case';
import { UpdateDashboardPrefsUseCase } from './application/update-dashboard-prefs.use-case';
import { WorkspaceFacade } from '../workspace/application/workspace.facade';
import { DashboardController } from './dashboard.controller';
import { DASHBOARD_PREFS_REPOSITORY } from './infrastructure/persistence/dashboard-prefs.repository';
import { ReportsController } from './reports.controller';
import { InMemoryDashboardPrefsRepository } from './testing/in-memory-dashboard-prefs.repository';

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

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const PARENT_ID = '22222222-2222-2222-2222-222222222222';
const STUDENT_HEADER = `Bearer ${STUDENT_ID}:student`;
const PARENT_HEADER = `Bearer ${PARENT_ID}:parent`;
const NOW = new Date();

describe('Analytics HTTP', () => {
  let app: NestFastifyApplication;
  let conversations: InMemoryConversationRepository;

  beforeEach(async () => {
    const profiles = new InMemoryProfileRepository();
    conversations = new InMemoryConversationRepository();
    profiles.seed(
      makeStudentUser({
        status: 'active',
        fullName: 'آوا محمدی',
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
    await new UpdateMyProfileUseCase(profiles).execute(
      {
        id: PARENT_ID,
        role: 'parent',
        email: 'parent@novis.app',
        status: 'active',
      },
      { fullName: 'سارا محمدی', childInviteCode: 'NOVIS-9A2K' },
    );
    // #23: the link is pending until the student approves it.
    const [link] = await profiles.listChildren(PARENT_ID);
    await profiles.approveParentLink(link.linkId, STUDENT_ID);

    conversations.seed({
      id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      studentId: STUDENT_ID,
      subject: 'math',
      title: 'معادله درجه دو',
      createdAt: NOW,
      updatedAt: NOW,
      lastMessageAt: NOW,
      messages: [
        {
          id: 'm1',
          conversationId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          role: 'user',
          content: 'دلتا چیست؟',
          createdAt: NOW,
          attachments: [],
        },
        {
          id: 'm2',
          conversationId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          role: 'assistant',
          content: 'یک قدم کوچک',
          createdAt: NOW,
          attachments: [],
        },
      ],
    });

    const moduleRef = await Test.createTestingModule({
      controllers: [DashboardController, ReportsController],
      providers: [
        { provide: PROFILE_REPOSITORY, useValue: profiles },
        { provide: CONVERSATION_REPOSITORY, useValue: conversations },
        { provide: LLM_PROVIDER, useValue: new FakeLlmProvider() },
        { provide: OCR_PROVIDER, useClass: FakeOcrProvider },
        { provide: OBJECT_STORAGE, useClass: InMemoryObjectStorage },
        MediaFacade,
        GetMyProfileUseCase,
        UpdateMyProfileUseCase,
        GetMyChildrenUseCase,
        GetStudentSnapshotUseCase,
        ListCohortStudentIdsUseCase,
        RequireLinkedChildUseCase,
        GetStudyTargetUseCase,
        UpdateStudyTargetUseCase,
        ProfileFacade,
        { provide: BillingFacade, useValue: new FakeBillingFacade() },
        ListConversationsUseCase,
        GetConversationUseCase,
        GetDailyUsageUseCase,
        GetProgressSignalsUseCase,
        CreateConversationUseCase,
        SendMessageUseCase,
        DeleteConversationUseCase,
        UploadAttachmentUseCase,
        AiTutorFacade,
        {
          provide: ExamFacade,
          useValue: {
            getStudentExamSignals: () =>
              Promise.resolve({
                attempts: 0,
                averagePercent: null,
                lastScore: null,
                topicAccuracy: [],
              }),
            getLastExamScore: () => Promise.resolve(null),
            getNextExamForStudent: () => Promise.resolve(null),
          },
        },
        AssembleProgressUseCase,
        GetStudentDashboardUseCase,
        GetParentDashboardUseCase,
        GetWeeklyReportPdfUseCase,
        GetDashboardPrefsUseCase,
        GetDesktopUseCase,
        {
          provide: WorkspaceFacade,
          useValue: {
            getStudyOverview: () =>
              Promise.resolve({
                minutesToday: 0,
                weekMinutes: 0,
                targetMinutes: null,
                streakDays: 0,
              }),
            listTasks: () =>
              Promise.resolve({
                studentId: STUDENT_ID,
                items: [],
                summary: {
                  overdue: 0,
                  dueToday: 0,
                  dueThisWeek: 0,
                  open: 0,
                  completedThisWeek: 0,
                  estimatedMinutesToday: 0,
                },
              }),
          },
        },
        UpdateDashboardPrefsUseCase,
        {
          provide: DASHBOARD_PREFS_REPOSITORY,
          useValue: new InMemoryDashboardPrefsRepository(),
        },
        AnalyticsFacade,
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

  it('requires auth for the student dashboard', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/student',
    });
    expect(response.statusCode).toBe(401);
  });

  it('returns the student dashboard', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/student',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.payload) as {
      studentId: string;
      questionsThisWeek: number;
    };
    expect(body.studentId).toBe(STUDENT_ID);
    expect(body.questionsThisWeek).toBeGreaterThanOrEqual(1);
  });

  it('forbids parents from the student dashboard', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/student',
      headers: { authorization: PARENT_HEADER },
    });
    expect(response.statusCode).toBe(403);
  });

  it('returns the parent dashboard for a linked child', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/dashboard/parent/${STUDENT_ID}`,
      headers: { authorization: PARENT_HEADER },
    });
    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.payload) as {
      parentId: string;
      child: { id: string };
      weeklyReport: { fileName: string };
    };
    expect(body.parentId).toBe(PARENT_ID);
    expect(body.child.id).toBe(STUDENT_ID);
    expect(body.weeklyReport.fileName).toMatch(/\.pdf$/);
  });

  it('downloads a weekly PDF for the student', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/reports/weekly/${STUDENT_ID}`,
      headers: { authorization: STUDENT_HEADER },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('application/pdf');
    expect(response.rawPayload.subarray(0, 4).toString()).toBe('%PDF');
  }, 15_000);

  it('requires auth for dashboard preferences', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/prefs',
    });
    expect(response.statusCode).toBe(401);
  });

  it('returns normalized defaults for dashboard preferences', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/prefs',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.payload) as {
      version: number;
      widgets: { id: string; visible: boolean; order: number }[];
    };
    expect(body.version).toBe(1);
    expect(body.widgets).toHaveLength(11);
    expect(body.widgets[0]).toEqual({
      id: 'greeting',
      visible: true,
      order: 0,
    });
  });

  it('round-trips dashboard preferences for the student', async () => {
    const put = await app.inject({
      method: 'PUT',
      url: '/dashboard/prefs',
      headers: { authorization: STUDENT_HEADER },
      payload: {
        widgets: [
          { id: 'messagesUnread', visible: true, order: 0 },
          { id: 'greeting', visible: false, order: 1 },
        ],
      },
    });
    expect(put.statusCode).toBe(200);

    const get = await app.inject({
      method: 'GET',
      url: '/dashboard/prefs',
      headers: { authorization: STUDENT_HEADER },
    });
    const body = JSON.parse(get.payload) as {
      widgets: { id: string; visible: boolean; order: number }[];
    };
    expect(body.widgets[0]).toEqual({
      id: 'messagesUnread',
      visible: true,
      order: 0,
    });
    expect(body.widgets[1]).toEqual({
      id: 'greeting',
      visible: false,
      order: 1,
    });
    expect(body.widgets).toHaveLength(11);
  });

  it('rejects unknown widget ids with VALIDATION', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: '/dashboard/prefs',
      headers: { authorization: STUDENT_HEADER },
      payload: { widgets: [{ id: 'unknown', visible: true, order: 0 }] },
    });
    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.payload)).toMatchObject({ code: 'VALIDATION' });
  });

  it('returns the desktop aggregate with normalized prefs and availability', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/desktop',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.payload) as {
      student: { id: string };
      prefs: { widgets: { id: string }[] };
      widgets: { studyToday: { minutes: number } | null };
      availability: Record<string, string>;
    };
    expect(body.student.id).toBe(STUDENT_ID);
    expect(body.prefs.widgets).toHaveLength(11);
    expect(body.widgets.studyToday).toEqual({
      minutes: 0,
      targetMinutes: null,
      weekMinutes: 0,
    });
    expect(body.availability.greeting).toBe('ok');
    expect(body.availability.activePlan).toBe('unavailable');
  });

  it('requires auth and forbids parents for the desktop aggregate', async () => {
    const anonymous = await app.inject({
      method: 'GET',
      url: '/dashboard/desktop',
    });
    expect(anonymous.statusCode).toBe(401);
    const parent = await app.inject({
      method: 'GET',
      url: '/dashboard/desktop',
      headers: { authorization: PARENT_HEADER },
    });
    expect(parent.statusCode).toBe(403);
  });

  it('forbids parents from dashboard preferences', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/prefs',
      headers: { authorization: PARENT_HEADER },
    });
    expect(response.statusCode).toBe(403);
  });
});
