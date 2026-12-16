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
import { GetProgressSignalsUseCase } from '../../ai-tutor/application/get-progress-signals.use-case';
import { AiTutorFacade } from '../../ai-tutor/application/ai-tutor.facade';
import { CreateConversationUseCase } from '../../ai-tutor/application/create-conversation.use-case';
import { DeleteConversationUseCase } from '../../ai-tutor/application/delete-conversation.use-case';
import { GetConversationUseCase } from '../../ai-tutor/application/get-conversation.use-case';
import { GetDailyUsageUseCase } from '../../ai-tutor/application/get-daily-usage.use-case';
import { ListConversationsUseCase } from '../../ai-tutor/application/list-conversations.use-case';
import { SendMessageUseCase } from '../../ai-tutor/application/send-message.use-case';
import { UploadAttachmentUseCase } from '../../ai-tutor/application/upload-attachment.use-case';
import { InMemoryConversationRepository } from '../../ai-tutor/testing/in-memory-conversation.repository';
import { FakeLlmProvider } from '../../ai-tutor/testing/fake-llm.provider';
import { FakeOcrProvider } from '../../ai-tutor/testing/fake-ocr.provider';
import { FakeBillingFacade } from '../../billing/testing/fake-billing.facade';
import { MediaFacade } from '../../media/application/media.facade';
import { InMemoryObjectStorage } from '../../media/testing/in-memory-object-storage';
import type { AuthUser } from '../../../common/auth';
import { AssembleProgressUseCase } from './assemble-progress.use-case';
import { GetParentDashboardUseCase } from './get-parent-dashboard.use-case';
import { GetStudentDashboardUseCase } from './get-student-dashboard.use-case';
import { GetWeeklyReportPdfUseCase } from './get-weekly-report-pdf.use-case';
import { BASELINE_SCORE } from '../domain/progress-score';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const PARENT_ID = '22222222-2222-2222-2222-222222222222';
const NOW = new Date();

function studentAuth(): AuthUser {
  return {
    id: STUDENT_ID,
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

describe('Analytics use cases', () => {
  let profiles: InMemoryProfileRepository;
  let conversations: InMemoryConversationRepository;
  let assemble: AssembleProgressUseCase;
  let getStudent: GetStudentDashboardUseCase;
  let getParent: GetParentDashboardUseCase;
  let getPdf: GetWeeklyReportPdfUseCase;
  let profileFacade: ProfileFacade;

  beforeEach(async () => {
    profiles = new InMemoryProfileRepository();
    conversations = new InMemoryConversationRepository();
    profileFacade = new ProfileFacade(
      new GetMyProfileUseCase(profiles),
      new UpdateMyProfileUseCase(profiles),
      new GetMyChildrenUseCase(profiles),
      new GetStudentSnapshotUseCase(profiles),
      new ListCohortStudentIdsUseCase(profiles),
      new RequireLinkedChildUseCase(profiles),
      new GetStudyTargetUseCase(profiles),
      new UpdateStudyTargetUseCase(profiles),
    );
    const llm = new FakeLlmProvider();
    const billing = new FakeBillingFacade();
    const storage = new InMemoryObjectStorage();
    const media = new MediaFacade(storage);
    const ocr = new FakeOcrProvider();
    const tutor = new AiTutorFacade(
      new ListConversationsUseCase(conversations),
      new GetConversationUseCase(conversations),
      new GetDailyUsageUseCase(conversations, billing as never),
      new CreateConversationUseCase(
        conversations,
        llm,
        profileFacade,
        billing as never,
      ),
      new SendMessageUseCase(
        conversations,
        llm,
        profileFacade,
        billing as never,
        media,
        ocr,
      ),
      new DeleteConversationUseCase(conversations),
      new GetProgressSignalsUseCase(conversations),
      new UploadAttachmentUseCase(conversations, media),
      media,
    );
    assemble = new AssembleProgressUseCase(tutor, profileFacade, {
      getStudentExamSignals: () =>
        Promise.resolve({
          attempts: 0,
          averagePercent: null,
          lastScore: null,
          topicAccuracy: [],
        }),
    } as never);
    getStudent = new GetStudentDashboardUseCase(assemble);
    getParent = new GetParentDashboardUseCase(assemble, profileFacade);
    getPdf = new GetWeeklyReportPdfUseCase(assemble, profileFacade);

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
    await new UpdateMyProfileUseCase(profiles).execute(parentAuth(), {
      fullName: 'سارا محمدی',
      childInviteCode: 'NOVIS-9A2K',
    });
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
          role: 'assistant',
          content: 'سلام',
          createdAt: NOW,
          attachments: [],
        },
        {
          id: 'm2',
          conversationId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          role: 'user',
          content: 'دلتا چیست؟',
          createdAt: NOW,
          attachments: [],
        },
        {
          id: 'm3',
          conversationId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          role: 'assistant',
          content: 'یک قدم کوچک',
          createdAt: NOW,
          attachments: [],
        },
      ],
    });
  });

  it('builds a student dashboard from real conversations', async () => {
    const dashboard = await getStudent.execute(studentAuth());
    expect(dashboard.studentId).toBe(STUDENT_ID);
    expect(dashboard.questionsThisWeek).toBeGreaterThanOrEqual(1);
    expect(dashboard.overallScore).toBeGreaterThan(BASELINE_SCORE);
    expect(dashboard.weakTopics[0]?.topic).toBe('معادله درجه دو');
    expect(dashboard.recentActivity[0]?.href).toContain('/chat/');
  });

  it('forbids parents from the student endpoint', async () => {
    await expect(getStudent.execute(parentAuth())).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('returns the parent dashboard for a linked child', async () => {
    const dashboard = await getParent.execute(parentAuth(), STUDENT_ID);
    expect(dashboard.studentId).toBe(STUDENT_ID);
    expect(dashboard.alerts.length).toBeGreaterThan(0);
    expect(dashboard.weeklyReport.fileName).toMatch(/\.pdf$/);
  });

  it('rejects an unlinked parent', async () => {
    await expect(
      getParent.execute(
        {
          id: '55555555-5555-5555-5555-555555555555',
          role: 'parent',
          email: 'other@novis.app',
          status: 'active',
        },
        STUDENT_ID,
      ),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('renders a PDF weekly report for the student', async () => {
    const report = await getPdf.execute(studentAuth(), STUDENT_ID);
    expect(report.fileName).toMatch(/\.pdf$/);
    expect(report.buffer.subarray(0, 4).toString()).toBe('%PDF');
  });
});
