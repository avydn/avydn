import { randomUUID } from 'crypto';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { ConfigService } from '@nestjs/config';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { LLM_PROVIDER } from '../src/modules/ai-tutor/infrastructure/llm/llm.provider';
import { FakeLlmProvider } from '../src/modules/ai-tutor/testing/fake-llm.provider';
import { KnowledgeFacade } from '../src/modules/knowledge/application/knowledge.facade';
import { MAILER } from '../src/modules/mail/domain/mailer';
import { InMemoryMailer } from '../src/modules/mail/testing/in-memory.mailer';

const API = '/api/v1';

type AuthBody = {
  accessToken: string;
  refreshToken: string;
  user: { id: string; role: string; email: string };
};

describe('Novis API (e2e)', () => {
  let app: NestFastifyApplication;
  let accessToken: string;
  let email: string;
  let createdUserId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter({ logger: false }),
    );
    // #140: same bootstrap pipeline as main.ts (prefix, validation pipe,
    // multipart) instead of a hand-copied subset that can drift.
    await configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    email = `e2e-${randomUUID()}@novis.test`;
    const registered = await app.inject({
      method: 'POST',
      url: `${API}/auth/register`,
      payload: {
        email,
        password: 'ci-pass-1234',
        fullName: 'آوا آزمون',
        role: 'student',
        acceptedTerms: true,
        parentalConsent: true,
      },
    });
    if (registered.statusCode !== 201) {
      throw new Error(
        `e2e register failed (${registered.statusCode}): ${registered.payload}`,
      );
    }
    const created = JSON.parse(registered.payload) as AuthBody;
    accessToken = created.accessToken;
    createdUserId = created.user.id;
  }, 60_000);

  afterAll(async () => {
    await app.close();
  });

  async function inject(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    options?: {
      token?: string;
      payload?: Record<string, unknown>;
      /** Distinct source IP so a test can dodge the shared register throttle. */
      ip?: string;
    },
  ) {
    return app.inject({
      method,
      url,
      remoteAddress: options?.ip,
      headers: options?.token
        ? { authorization: `Bearer ${options.token}` }
        : undefined,
      payload: options?.payload,
    });
  }

  it('GET /health is live without the API prefix', async () => {
    const response = await inject('GET', '/health');
    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.payload) as {
      status: string;
      service: string;
    };
    expect(body.status).toBe('ok');
    expect(body.service).toBe('novis-api');
  });

  it('GET /ready confirms Postgres', async () => {
    const response = await inject('GET', '/ready');
    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.payload) as {
      status: string;
      checks: { database: string };
    };
    expect(body.status).toBe('ready');
    expect(body.checks.database).toBe('up');
  });

  // #18: the HNSW index lives only in raw migrations (schema.prisma cannot
  // declare it) and was once dropped as drift. Guard `migrate deploy`.
  it('keeps the knowledge_chunks HNSW index after migrate deploy (#18)', async () => {
    const prisma = app.get(PrismaService);
    const indexes = await prisma.$queryRaw<
      Array<{ indexname: string; indexdef: string }>
    >`
      SELECT indexname, indexdef FROM pg_indexes
      WHERE tablename = 'knowledge_chunks'
        AND indexname = 'knowledge_chunks_embedding_hnsw'
    `;
    expect(indexes).toHaveLength(1);
    expect(indexes[0].indexdef).toContain('USING hnsw');
    expect(indexes[0].indexdef).toContain('vector_cosine_ops');

    // Planner proof for the core RAG shape (ORDER BY <=> ... LIMIT).
    // enable_seqscan=off (transaction-local) keeps this deterministic on
    // the tiny CI table, where cost alone might pick a sort over the index.
    const vector = `[1${',0'.repeat(1535)}]`;
    const plan = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL enable_seqscan = off`;
      const rows = await tx.$queryRaw<Array<{ 'QUERY PLAN': string }>>`
        EXPLAIN SELECT c.id FROM knowledge_chunks c
        WHERE c.embedding IS NOT NULL
        ORDER BY c.embedding <=> ${vector}::vector
        LIMIT 5
      `;
      return rows.map((row) => row['QUERY PLAN']).join('\n');
    });
    expect(plan).toContain('knowledge_chunks_embedding_hnsw');
    expect(plan).not.toMatch(/Seq Scan on knowledge_chunks/);
  });

  it('rejects unauthenticated profile access', async () => {
    const response = await inject('GET', `${API}/me`);
    expect(response.statusCode).toBe(401);
  });

  it('logs in and reads the student profile', async () => {
    const loggedIn = await inject('POST', `${API}/auth/login`, {
      payload: { email, password: 'ci-pass-1234' },
    });
    expect(loggedIn.statusCode).toBe(200);
    const session = JSON.parse(loggedIn.payload) as AuthBody;
    expect(session.accessToken.length).toBeGreaterThan(16);
    expect(session.user.email).toBe(email);

    const me = await inject('GET', `${API}/me`, { token: session.accessToken });
    expect(me.statusCode).toBe(200);
    const profile = JSON.parse(me.payload) as {
      email: string;
      role: string;
    };
    expect(profile.email).toBe(email);
    expect(profile.role).toBe('student');
  });

  it('serves empty student surfaces after registration', async () => {
    const conversations = await inject('GET', `${API}/conversations`, {
      token: accessToken,
    });
    expect(conversations.statusCode).toBe(200);
    const conversationList = JSON.parse(conversations.payload) as unknown[];
    expect(conversationList).toEqual([]);

    const quota = await inject('GET', `${API}/conversations/quota`, {
      token: accessToken,
    });
    expect(quota.statusCode).toBe(200);

    const plans = await inject('GET', `${API}/billing/plans`, {
      token: accessToken,
    });
    expect(plans.statusCode).toBe(200);
    const planList = JSON.parse(plans.payload) as Array<{ code: string }>;
    expect(planList.some((plan) => plan.code === 'student_monthly')).toBe(true);

    const exams = await inject('GET', `${API}/exams`, { token: accessToken });
    expect(exams.statusCode).toBe(200);

    const examQuota = await inject('GET', `${API}/exams/quota`, {
      token: accessToken,
    });
    expect(examQuota.statusCode).toBe(200);

    const tasks = await inject('GET', `${API}/tasks`, { token: accessToken });
    expect(tasks.statusCode).toBe(200);

    const bank = await inject('GET', `${API}/question-bank`, {
      token: accessToken,
    });
    expect(bank.statusCode).toBe(200);

    const dashboard = await inject('GET', `${API}/dashboard/student`, {
      token: accessToken,
    });
    expect(dashboard.statusCode).toBe(200);
  });

  it('does not reveal whether an email has an account on password reset', async () => {
    const missing = await inject('POST', `${API}/auth/password/reset`, {
      payload: { email: `missing-${randomUUID()}@novis.test` },
    });
    const existing = await inject('POST', `${API}/auth/password/reset`, {
      payload: { email },
    });
    expect(missing.statusCode).toBe(200);
    expect(existing.statusCode).toBe(200);
    expect(JSON.parse(missing.payload)).toEqual({ ok: true });
    expect(JSON.parse(existing.payload)).toEqual({ ok: true });
  });

  it('blocks checkout until email is verified, then allows reset after verify', async () => {
    const mailer = app.get<InMemoryMailer>(MAILER);
    const verifyToken = tokenFromMail(mailer, '/verify-email');

    const blocked = await inject('POST', `${API}/billing/checkout`, {
      token: accessToken,
      payload: { planCode: 'student_monthly', acceptedTerms: true },
    });
    expect(blocked.statusCode).toBe(403);
    expect(JSON.parse(blocked.payload)).toMatchObject({
      code: 'EMAIL_NOT_VERIFIED',
    });

    const verified = await inject('POST', `${API}/auth/email/verify`, {
      payload: { token: verifyToken },
    });
    expect(verified.statusCode).toBe(200);

    const checkout = await inject('POST', `${API}/billing/checkout`, {
      token: accessToken,
      payload: { planCode: 'student_monthly', acceptedTerms: true },
    });
    expect(checkout.statusCode).toBe(201);
    const checkoutBody = JSON.parse(checkout.payload) as { paymentId: string };
    const settled = await inject('POST', `${API}/billing/sandbox/complete`, {
      token: accessToken,
      payload: { paymentId: checkoutBody.paymentId },
    });
    expect(settled.statusCode).toBe(200);
    const settledBody = JSON.parse(settled.payload) as {
      receipt: {
        amountToman: number;
        authority: string;
        refId: string;
        planCode: string;
      };
    };
    expect(settledBody.receipt).toMatchObject({
      amountToman: 700_000,
      planCode: 'student_monthly',
    });

    const receipt = await inject('GET', `${API}/billing/receipt`, {
      token: accessToken,
    });
    expect(receipt.statusCode).toBe(200);
    const receiptBody = JSON.parse(receipt.payload) as {
      receipt: {
        amountToman: number;
        authority: string;
        refId: string;
        planCode: string;
      };
    };
    expect(receiptBody.receipt).toEqual(settledBody.receipt);
    const receiptMail = mailer.sent.find((item) =>
      item.subject.includes('رسید پرداخت'),
    );
    expect(receiptMail?.text).toContain('۷۰۰٬۰۰۰ تومان');
    expect(receiptMail?.text).toContain(receiptBody.receipt.authority);
    expect(receiptMail?.text).toContain(receiptBody.receipt.refId);

    mailer.clear();
    const resetRequest = await inject('POST', `${API}/auth/password/reset`, {
      payload: { email },
    });
    expect(resetRequest.statusCode).toBe(200);
    const resetToken = tokenFromMail(mailer, '/reset-password');

    const confirmed = await inject(
      'POST',
      `${API}/auth/password/reset/confirm`,
      {
        payload: { token: resetToken, password: 'ci-pass-5678' },
      },
    );
    expect(confirmed.statusCode).toBe(200);

    const oldLogin = await inject('POST', `${API}/auth/login`, {
      payload: { email, password: 'ci-pass-1234' },
    });
    expect(oldLogin.statusCode).toBe(401);

    const newLogin = await inject('POST', `${API}/auth/login`, {
      payload: { email, password: 'ci-pass-5678' },
    });
    expect(newLogin.statusCode).toBe(200);
  });

  it('logs a study session and exposes it in stats and the desktop aggregate', async () => {
    const startedAt = new Date().toISOString();
    const created = await inject('POST', `${API}/study/sessions`, {
      token: accessToken,
      payload: {
        subject: 'math',
        topic: 'معادله درجه دو',
        startedAt,
        durationMinutes: 45,
        focusScore: 4,
        source: 'manual',
      },
    });
    expect(created.statusCode).toBe(201);
    const createdBody = JSON.parse(created.payload) as {
      session: { id: string; durationMinutes: number; studentId: string };
      overlapWarning: boolean;
    };
    expect(createdBody.session.durationMinutes).toBe(45);
    expect(createdBody.overlapWarning).toBe(false);

    const timer = await inject('POST', `${API}/study/sessions`, {
      token: accessToken,
      payload: {
        subject: 'physics',
        startedAt: new Date(Date.now() - 25 * 60_000).toISOString(),
        durationMinutes: 25,
        source: 'timer',
      },
    });
    expect(timer.statusCode).toBe(201);
    expect(
      (JSON.parse(timer.payload) as { session: { source: string } }).session
        .source,
    ).toBe('timer');

    const listed = await inject('GET', `${API}/study/sessions`, {
      token: accessToken,
    });
    expect(listed.statusCode).toBe(200);
    const listBody = JSON.parse(listed.payload) as {
      items: { id: string }[];
      totalMinutes: number;
    };
    expect(
      listBody.items.some((item) => item.id === createdBody.session.id),
    ).toBe(true);
    expect(listBody.totalMinutes).toBeGreaterThanOrEqual(70);

    const stats = await inject('GET', `${API}/study/stats?range=week`, {
      token: accessToken,
    });
    expect(stats.statusCode).toBe(200);
    const statsBody = JSON.parse(stats.payload) as {
      totalMinutes: number;
      todayMinutes: number;
      daily: { date: string; minutes: number }[];
    };
    expect(statsBody.totalMinutes).toBeGreaterThanOrEqual(45);
    expect(statsBody.todayMinutes).toBeGreaterThanOrEqual(45);
    expect(statsBody.daily).toHaveLength(7);

    const desktop = await inject('GET', `${API}/dashboard/desktop`, {
      token: accessToken,
    });
    expect(desktop.statusCode).toBe(200);
    const desktopBody = JSON.parse(desktop.payload) as {
      widgets: {
        studyToday: { minutes: number; weekMinutes: number } | null;
      };
      availability: { studyToday: string };
      prefs: { widgets: unknown[] };
    };
    expect(desktopBody.widgets.studyToday?.minutes).toBeGreaterThanOrEqual(45);
    expect(desktopBody.widgets.studyToday?.weekMinutes).toBeGreaterThanOrEqual(
      45,
    );
    expect(desktopBody.availability.studyToday).toBe('ok');
    expect(desktopBody.prefs.widgets).toHaveLength(11);

    const patched = await inject('PATCH', `${API}/me/study-target`, {
      token: accessToken,
      payload: { weeklyStudyTargetMinutes: 700 },
    });
    expect(patched.statusCode).toBe(200);
    expect(JSON.parse(patched.payload)).toEqual({
      weeklyStudyTargetMinutes: 700,
    });
    const badTarget = await inject('PATCH', `${API}/me/study-target`, {
      token: accessToken,
      payload: { weeklyStudyTargetMinutes: 30 },
    });
    expect(badTarget.statusCode).toBe(400);

    const updatedStats = await inject('GET', `${API}/study/stats?range=week`, {
      token: accessToken,
    });
    expect(
      (JSON.parse(updatedStats.payload) as { targetMinutes: number })
        .targetMinutes,
    ).toBe(700);
  }, 30_000);

  it('does not let another student read or change a study session', async () => {
    const otherEmail = `e2e-other-${randomUUID()}@novis.test`;
    const registered = await inject('POST', `${API}/auth/register`, {
      payload: {
        email: otherEmail,
        password: 'ci-pass-1234',
        fullName: 'دانشآموز دوم',
        role: 'student',
        acceptedTerms: true,
        parentalConsent: true,
      },
    });
    expect(registered.statusCode).toBe(201);
    const otherToken = (JSON.parse(registered.payload) as AuthBody).accessToken;

    const created = await inject('POST', `${API}/study/sessions`, {
      token: accessToken,
      payload: {
        subject: 'science',
        startedAt: new Date().toISOString(),
        durationMinutes: 20,
      },
    });
    expect(created.statusCode).toBe(201);
    const id = (JSON.parse(created.payload) as { session: { id: string } })
      .session.id;

    const patched = await inject('PATCH', `${API}/study/sessions/${id}`, {
      token: otherToken,
      payload: { durationMinutes: 90 },
    });
    expect(patched.statusCode).toBe(404);
    expect(JSON.parse(patched.payload)).toMatchObject({ code: 'NOT_FOUND' });

    const removed = await inject('DELETE', `${API}/study/sessions/${id}`, {
      token: otherToken,
    });
    expect(removed.statusCode).toBe(404);

    const anonymous = await inject('GET', `${API}/study/sessions`, {});
    expect(anonymous.statusCode).toBe(401);
  }, 30_000);

  it('refuses register and checkout without legal consent', async () => {
    const denied = await inject('POST', `${API}/auth/register`, {
      payload: {
        email: `e2e-legal-${randomUUID()}@novis.test`,
        password: 'ci-pass-1234',
        fullName: 'بدون رضایت',
        role: 'student',
        acceptedTerms: true,
      },
    });
    expect(denied.statusCode).toBe(403);
    expect(JSON.parse(denied.payload)).toMatchObject({
      code: 'PARENTAL_CONSENT_REQUIRED',
    });

    const noTerms = await inject('POST', `${API}/auth/register`, {
      payload: {
        email: `e2e-legal-${randomUUID()}@novis.test`,
        password: 'ci-pass-1234',
        fullName: 'بدون قوانین',
        role: 'parent',
        acceptedTerms: false,
      },
    });
    expect(noTerms.statusCode).toBe(403);
    expect(JSON.parse(noTerms.payload)).toMatchObject({
      code: 'TERMS_NOT_ACCEPTED',
    });

    const checkout = await inject('POST', `${API}/billing/checkout`, {
      token: accessToken,
      payload: { planCode: 'student_monthly', acceptedTerms: false },
    });
    expect(checkout.statusCode).toBe(403);
    expect(JSON.parse(checkout.payload)).toMatchObject({
      code: 'TERMS_NOT_ACCEPTED',
    });
  });

  it('runs a public exam from start to analysis without leaking the key early', async () => {
    const teacherEmail = `e2e-teacher-${randomUUID()}@novis.test`;
    const teacherRegister = await inject('POST', `${API}/auth/register`, {
      payload: {
        email: teacherEmail,
        password: 'ci-pass-1234',
        fullName: 'معلم آزمون',
        role: 'teacher',
        acceptedTerms: true,
      },
    });
    expect(teacherRegister.statusCode).toBe(201);
    const teacherToken = (JSON.parse(teacherRegister.payload) as AuthBody)
      .accessToken;

    const questionIds: string[] = [];
    for (const key of ['a', 'b']) {
      const created = await inject('POST', `${API}/question-bank`, {
        token: teacherToken,
        payload: {
          type: 'multiple_choice',
          difficulty: 'medium',
          grade: 9,
          subject: 'math',
          topic: 'معادله',
          stem: `سوال آزمون شماره ${key}`,
          choices: [
            { key: 'a', text: 'الف' },
            { key: 'b', text: 'ب' },
          ],
          correctKey: key,
        },
      });
      expect(created.statusCode).toBe(201);
      questionIds.push((JSON.parse(created.payload) as { id: string }).id);
    }

    const createdExam = await inject('POST', `${API}/exams`, {
      token: teacherToken,
      payload: {
        title: 'آزمونک آزمایشی',
        grade: 9,
        subject: 'math',
        access: 'public',
        durationMinutes: 30,
        questionIds,
      },
    });
    expect(createdExam.statusCode).toBe(201);
    const examId = (JSON.parse(createdExam.payload) as { id: string }).id;

    // #13: staff positive controls — the teacher still sees answer keys.
    const teacherQuestion = await inject(
      'GET',
      `${API}/question-bank/${questionIds[0]}`,
      { token: teacherToken },
    );
    expect(teacherQuestion.statusCode).toBe(200);
    expect(
      (JSON.parse(teacherQuestion.payload) as { correctKey: string | null })
        .correctKey,
    ).toBe('a');

    const teacherExam = await inject('GET', `${API}/exams/${examId}`, {
      token: teacherToken,
    });
    expect(teacherExam.statusCode).toBe(200);
    const teacherExamBody = JSON.parse(teacherExam.payload) as {
      questions: Array<{ question: { correctKey: string | null } }>;
    };
    expect(
      teacherExamBody.questions.map((link) => link.question.correctKey),
    ).toEqual(['a', 'b']);

    // #13: catalog questions a learner may browse, incl. an essay rubric.
    // Promote this test's teacher (no extra register: the suite is near the
    // auth rate limit) — platform_admin may write to the official catalog.
    await app.get(PrismaService).user.update({
      where: { email: teacherEmail },
      data: { role: 'platform_admin' },
    });
    const adminToken = teacherToken;

    const catalogMc = await inject('POST', `${API}/question-bank`, {
      token: adminToken,
      payload: {
        type: 'multiple_choice',
        difficulty: 'medium',
        grade: 9,
        subject: 'math',
        topic: 'معادله',
        stem: 'سوال رسمی کلیددار',
        choices: [
          { key: 'a', text: 'الف' },
          { key: 'b', text: 'ب' },
        ],
        correctKey: 'b',
        visibility: 'catalog',
      },
    });
    expect(catalogMc.statusCode).toBe(201);
    const catalogMcId = (JSON.parse(catalogMc.payload) as { id: string }).id;

    const catalogEssay = await inject('POST', `${API}/question-bank`, {
      token: adminToken,
      payload: {
        type: 'essay',
        difficulty: 'medium',
        grade: 9,
        subject: 'math',
        topic: 'معادله',
        stem: 'سوال تشریحی رسمی',
        essayRubric: 'rubric-secret-13',
        visibility: 'catalog',
      },
    });
    expect(catalogEssay.statusCode).toBe(201);
    const catalogEssayId = (JSON.parse(catalogEssay.payload) as { id: string })
      .id;

    type BankItem = {
      id: string;
      correctKey: string | null;
      essayRubric: string | null;
    };
    const studentBank = await inject(
      'GET',
      `${API}/question-bank?scope=catalog`,
      { token: accessToken },
    );
    expect(studentBank.statusCode).toBe(200);
    const studentBankBody = JSON.parse(studentBank.payload) as {
      items: BankItem[];
    };
    expect(studentBankBody.items.map((item) => item.id)).toEqual(
      expect.arrayContaining([catalogMcId, catalogEssayId]),
    );
    for (const item of studentBankBody.items) {
      expect(item.correctKey).toBeNull();
      expect(item.essayRubric).toBeNull();
    }
    expect(studentBank.payload).not.toContain('rubric-secret-13');

    const studentQuestion = await inject(
      'GET',
      `${API}/question-bank/${catalogMcId}`,
      { token: accessToken },
    );
    expect(studentQuestion.statusCode).toBe(200);
    expect(
      (JSON.parse(studentQuestion.payload) as BankItem).correctKey,
    ).toBeNull();

    // #13: a student-owned exam never carries keys in create/detail either.
    const studentExam = await inject('POST', `${API}/exams`, {
      token: accessToken,
      payload: {
        title: 'آزمون دانش‌آموز',
        grade: 9,
        subject: 'math',
        access: 'owner',
        durationMinutes: 30,
        questionIds: [catalogMcId, catalogEssayId],
      },
    });
    expect(studentExam.statusCode).toBe(201);
    const studentExamBody = JSON.parse(studentExam.payload) as {
      id: string;
      questions: Array<{ question: BankItem }>;
    };
    for (const link of studentExamBody.questions) {
      expect(link.question.correctKey).toBeNull();
      expect(link.question.essayRubric).toBeNull();
    }
    expect(studentExam.payload).not.toContain('rubric-secret-13');

    const studentExamDetail = await inject(
      'GET',
      `${API}/exams/${studentExamBody.id}`,
      { token: accessToken },
    );
    expect(studentExamDetail.statusCode).toBe(200);
    const studentExamDetailBody = JSON.parse(studentExamDetail.payload) as {
      questions: Array<{ question: BankItem }>;
    };
    for (const link of studentExamDetailBody.questions) {
      expect(link.question.correctKey).toBeNull();
      expect(link.question.essayRubric).toBeNull();
    }

    // #54: learners cannot persist includeAnswerKey (create/generate/update).
    const studentFlaggedCreate = await inject('POST', `${API}/exams`, {
      token: accessToken,
      payload: {
        title: 'آزمون دانش‌آموز کلیددار',
        grade: 9,
        subject: 'math',
        access: 'owner',
        durationMinutes: 30,
        includeAnswerKey: true,
        questionIds: [catalogMcId],
      },
    });
    expect(studentFlaggedCreate.statusCode).toBe(403);
    expect(JSON.parse(studentFlaggedCreate.payload)).toMatchObject({
      code: 'FORBIDDEN',
    });

    const studentFlaggedGenerate = await inject(
      'POST',
      `${API}/exams/generate`,
      {
        token: accessToken,
        payload: {
          title: 'آزمون تولیدی کلیددار',
          grade: 9,
          subject: 'math',
          count: 1,
          includeAnswerKey: true,
        },
      },
    );
    expect(studentFlaggedGenerate.statusCode).toBe(403);

    const studentFlaggedPatch = await inject(
      'PATCH',
      `${API}/exams/${studentExamBody.id}`,
      { token: accessToken, payload: { includeAnswerKey: true } },
    );
    expect(studentFlaggedPatch.statusCode).toBe(403);

    const studentClearedPatch = await inject(
      'PATCH',
      `${API}/exams/${studentExamBody.id}`,
      { token: accessToken, payload: { includeAnswerKey: false } },
    );
    expect(studentClearedPatch.statusCode).toBe(200);

    // #54: a legacy learner-set flag (direct DB write, as persisted before
    // the write guard) must not change the student's PDF download.
    const studentPdfBefore = await inject(
      'GET',
      `${API}/exams/${studentExamBody.id}/pdf`,
      { token: accessToken },
    );
    expect(studentPdfBefore.statusCode).toBe(200);
    expect(studentPdfBefore.headers['content-type']).toContain(
      'application/pdf',
    );
    expect(studentPdfBefore.rawPayload.slice(0, 4).toString()).toBe('%PDF');
    await app.get(PrismaService).exam.update({
      where: { id: studentExamBody.id },
      data: { includeAnswerKey: true },
    });
    const studentPdfLegacyFlag = await inject(
      'GET',
      `${API}/exams/${studentExamBody.id}/pdf`,
      { token: accessToken },
    );
    expect(studentPdfLegacyFlag.statusCode).toBe(200);
    expect(studentPdfLegacyFlag.rawPayload.length).toBe(
      studentPdfBefore.rawPayload.length,
    );

    // #54: staff may still set the flag and download the keyed PDF.
    const staffKeyedExam = await inject('POST', `${API}/exams`, {
      token: adminToken,
      payload: {
        title: 'آزمون کارکنان کلیددار',
        grade: 9,
        subject: 'math',
        access: 'public',
        includeAnswerKey: true,
        questionIds: [catalogMcId, catalogEssayId],
      },
    });
    expect(staffKeyedExam.statusCode).toBe(201);
    const staffKeyedBody = JSON.parse(staffKeyedExam.payload) as {
      id: string;
      includeAnswerKey: boolean;
    };
    expect(staffKeyedBody.includeAnswerKey).toBe(true);

    const staffPdf = await inject(
      'GET',
      `${API}/exams/${staffKeyedBody.id}/pdf`,
      { token: adminToken },
    );
    expect(staffPdf.statusCode).toBe(200);
    expect(staffPdf.headers['content-type']).toContain('application/pdf');
    expect(staffPdf.rawPayload.slice(0, 4).toString()).toBe('%PDF');

    const available = await inject('GET', `${API}/exams/available`, {
      token: accessToken,
    });
    expect(available.statusCode).toBe(200);
    const availableBody = JSON.parse(available.payload) as {
      items: Array<{ id: string }>;
    };
    expect(availableBody.items.some((item) => item.id === examId)).toBe(true);
    expect(available.payload).not.toContain('correctKey');

    const started = await inject('POST', `${API}/exams/${examId}/attempts`, {
      token: accessToken,
    });
    expect([200, 201]).toContain(started.statusCode);
    const attempt = JSON.parse(started.payload) as {
      id: string;
      questions: Array<Record<string, unknown>>;
    };
    expect(attempt.questions).toHaveLength(2);
    expect(started.payload).not.toContain('correctKey');
    expect(started.payload).not.toContain('essayRubric');

    // #111: a fresh attempt has no drafts, so the empty autosave payload is
    // a no-op (200) instead of a 400 that used to block the following submit.
    const emptySave = await inject(
      'PATCH',
      `${API}/exams/attempts/${attempt.id}`,
      { token: accessToken, payload: { answers: [] } },
    );
    expect(emptySave.statusCode).toBe(200);
    expect(JSON.parse(emptySave.payload)).toHaveProperty('answersSavedAt');

    const earlyResult = await inject(
      'GET',
      `${API}/exams/attempts/${attempt.id}/result`,
      { token: accessToken },
    );
    expect(earlyResult.statusCode).toBe(409);
    expect(JSON.parse(earlyResult.payload)).toMatchObject({
      code: 'ATTEMPT_SUBMITTED',
    });

    const readAttempt = await inject(
      'GET',
      `${API}/exams/attempts/${attempt.id}`,
      { token: accessToken },
    );
    expect(readAttempt.statusCode).toBe(200);
    expect(readAttempt.payload).not.toContain('correctKey');

    const secondEmail = `e2e-other-${randomUUID()}@novis.test`;
    const secondRegister = await inject('POST', `${API}/auth/register`, {
      payload: {
        email: secondEmail,
        password: 'ci-pass-1234',
        fullName: 'دانش آموز دوم',
        role: 'student',
        acceptedTerms: true,
        parentalConsent: true,
      },
    });
    expect(secondRegister.statusCode).toBe(201);
    const otherToken = (JSON.parse(secondRegister.payload) as AuthBody)
      .accessToken;
    const denied = await inject('GET', `${API}/exams/attempts/${attempt.id}`, {
      token: otherToken,
    });
    expect([403, 404]).toContain(denied.statusCode);
    const deniedSave = await inject(
      'PATCH',
      `${API}/exams/attempts/${attempt.id}`,
      {
        token: otherToken,
        payload: {
          answers: [
            { examQuestionId: attempt.questions[0].id, selectedKey: 'a' },
          ],
        },
      },
    );
    expect([403, 404]).toContain(deniedSave.statusCode);

    // #109: answer only the first question; the second stays untouched and
    // has no answer row at all when submit grades it blank.
    const saved = await inject('PATCH', `${API}/exams/attempts/${attempt.id}`, {
      token: accessToken,
      payload: {
        answers: [
          { examQuestionId: attempt.questions[0].id, selectedKey: 'a' },
        ],
      },
    });
    expect(saved.statusCode).toBe(200);
    expect(JSON.parse(saved.payload)).toHaveProperty('answersSavedAt');

    const submitted = await inject(
      'POST',
      `${API}/exams/attempts/${attempt.id}/submit`,
      { token: accessToken },
    );
    expect(submitted.statusCode).toBe(200);
    const result = JSON.parse(submitted.payload) as {
      attemptId: string;
      status: string;
      score: number;
      maxScore: number;
      correctCount: number;
      wrongCount: number;
      blankCount: number;
      questions: Array<{
        correctKey: string;
        awardedPoints: number | null;
        isCorrect: boolean | null;
      }>;
    };
    expect(result).toMatchObject({
      attemptId: attempt.id,
      status: 'submitted',
      score: 1,
      maxScore: 2,
      correctCount: 1,
      wrongCount: 0,
      blankCount: 1,
    });
    expect(result.questions[0].correctKey).toBeTruthy();
    // The untouched question is graded blank, not skipped or 500.
    expect(result.questions[1]).toMatchObject({
      awardedPoints: 0,
      isCorrect: false,
    });

    const again = await inject(
      'POST',
      `${API}/exams/attempts/${attempt.id}/submit`,
      { token: accessToken },
    );
    expect(again.statusCode).toBe(200);
    expect(JSON.parse(again.payload)).toEqual(result);

    const analysis = await inject('GET', `${API}/exams/${examId}/analysis`, {
      token: teacherToken,
    });
    expect(analysis.statusCode).toBe(200);
    expect(JSON.parse(analysis.payload)).toMatchObject({
      exam: { attemptCount: 1 },
    });
    const participants = await inject(
      'GET',
      `${API}/exams/${examId}/attempts`,
      {
        token: teacherToken,
      },
    );
    expect(participants.statusCode).toBe(200);
    expect((JSON.parse(participants.payload) as { total: number }).total).toBe(
      1,
    );
  }, 60_000);

  it('grounds a tutor answer in an ingested document and disables retrieval on demand', async () => {
    const adminEmail = `e2e-admin-${randomUUID()}@novis.test`;
    const registered = await inject('POST', `${API}/auth/register`, {
      payload: {
        email: adminEmail,
        password: 'ci-pass-1234',
        fullName: 'مدیر دانشنامه',
        role: 'teacher',
        acceptedTerms: true,
      },
    });
    expect(registered.statusCode).toBe(201);
    const adminToken = (JSON.parse(registered.payload) as AuthBody).accessToken;
    await app.get(PrismaService).user.update({
      where: { email: adminEmail },
      data: { role: 'platform_admin' },
    });

    const config = app.get(ConfigService);
    const originalRag = config.get<boolean>('app.rag.enabled');
    config.set('app.rag.enabled', true);
    const content = `فصل اول: مشتق (${randomUUID()})\n${'مشتق تابعی است که نرخ تغییرات آن را نشان می\u200dدهد. '.repeat(30)}`;
    const denied = await inject('POST', `${API}/knowledge/documents/text`, {
      token: accessToken,
      payload: { title: 'منبع آزمون', subject: 'math', content },
    });
    expect(denied.statusCode).toBe(403);

    const created = await inject('POST', `${API}/knowledge/documents/text`, {
      token: adminToken,
      payload: { title: 'منبع مشتق', subject: 'math', content },
    });
    expect(created.statusCode).toBe(201);
    const documentId = (JSON.parse(created.payload) as { id: string }).id;
    await app.get(KnowledgeFacade).waitForIdle();

    const ready = await inject(
      'GET',
      `${API}/knowledge/documents/${documentId}`,
      {
        token: adminToken,
      },
    );
    expect(ready.statusCode).toBe(200);
    expect(JSON.parse(ready.payload)).toMatchObject({
      status: 'ready',
      title: 'منبع مشتق',
    });

    const conversation = await inject('POST', `${API}/conversations`, {
      token: accessToken,
      payload: { subject: 'math' },
    });
    expect(conversation.statusCode).toBe(201);
    const conversationId = (JSON.parse(conversation.payload) as { id: string })
      .id;

    const storedChunk = await app.get(PrismaService).knowledgeChunk.findFirst({
      where: { documentId },
      orderBy: { chunkIndex: 'asc' },
    });
    expect(storedChunk?.content.length).toBeGreaterThan(0);
    const llm = app.get<FakeLlmProvider>(LLM_PROVIDER);
    llm.queueTurn({
      toolCalls: [
        {
          id: 'rag-1',
          name: 'search_textbook',
          arguments: JSON.stringify({ query: 'مشتق', subject: 'math' }),
        },
      ],
    });
    llm.queueTurn({ content: 'پاسخ بر اساس کتاب' });
    const grounded = await inject(
      'POST',
      `${API}/conversations/${conversationId}/messages`,
      { token: accessToken, payload: { content: 'مشتق را توضیح بده' } },
    );
    expect(grounded.statusCode).toBe(200);
    const groundedBody = JSON.parse(grounded.payload) as {
      messages: Array<{
        role: string;
        metaJson?: { citations?: Array<{ title: string }> };
      }>;
    };
    const assistant = groundedBody.messages
      .filter((m) => m.role === 'assistant')
      .pop();
    expect(assistant?.metaJson?.citations?.[0]?.title).toBe('منبع مشتق');

    config.set('app.rag.enabled', false);
    llm.turns.length = 0;
    const plain = await inject(
      'POST',
      `${API}/conversations/${conversationId}/messages`,
      { token: accessToken, payload: { content: 'سوال دوم' } },
    );
    expect(plain.statusCode).toBe(200);
    const plainBody = JSON.parse(plain.payload) as {
      messages: Array<{ role: string; metaJson?: { citations?: unknown[] } }>;
    };
    const plainAssistant = plainBody.messages
      .filter((m) => m.role === 'assistant')
      .pop();
    expect(plainAssistant?.metaJson ?? null).toBeNull();
    config.set('app.rag.enabled', originalRag);
  }, 60_000);

  it('never exceeds the daily question quota under parallel messages (#20)', async () => {
    // Reuses the suite user (no extra register: the suite is near the
    // register rate limit) and seeds its quota row directly. Later tests
    // do not send tutor messages as this user, so the spent quota is inert.
    const conversation = await inject('POST', `${API}/conversations`, {
      token: accessToken,
      payload: { subject: 'math' },
    });
    expect(conversation.statusCode).toBe(201);
    const conversationId = (JSON.parse(conversation.payload) as { id: string })
      .id;

    const prisma = app.get(PrismaService);
    const todayKey = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const day = new Date(`${todayKey}T00:00:00.000Z`);
    // The suite user may hold a paid entitlement by now; seed relative to
    // the limit the API actually reports for them.
    const quotaResponse = await inject('GET', `${API}/conversations/quota`, {
      token: accessToken,
    });
    expect(quotaResponse.statusCode).toBe(200);
    const limit = (JSON.parse(quotaResponse.payload) as { limit: number })
      .limit;
    await prisma.usageQuota.upsert({
      where: { userId_day: { userId: createdUserId, day } },
      create: {
        userId: createdUserId,
        day,
        aiQuestionsUsed: limit - 1,
        aiQuestionsLimit: limit,
      },
      update: { aiQuestionsUsed: limit - 1, aiQuestionsLimit: limit },
    });

    try {
      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          inject('POST', `${API}/conversations/${conversationId}/messages`, {
            token: accessToken,
            payload: { content: 'سوال هم‌زمان' },
          }),
        ),
      );
      expect(responses.filter((r) => r.statusCode === 200)).toHaveLength(1);
      expect(responses.filter((r) => r.statusCode === 429)).toHaveLength(4);

      const row = await prisma.usageQuota.findUnique({
        where: { userId_day: { userId: createdUserId, day } },
      });
      expect(row?.aiQuestionsLimit).toBe(limit);
      expect(row?.aiQuestionsUsed).toBe(limit);
      expect(row?.aiQuestionsUsed).toBeLessThanOrEqual(
        row?.aiQuestionsLimit ?? 0,
      );
    } finally {
      // Restore the shared suite user so later tests can spend quota again.
      await prisma.usageQuota.deleteMany({
        where: { userId: createdUserId, day },
      });
    }
  }, 60_000);

  it('generates, edits and applies a study plan idempotently', async () => {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const weekday = (new Date(`${today}T12:00:00+03:30`).getUTCDay() + 1) % 7;
    const weekStart = new Date(`${today}T00:00:00.000Z`);
    weekStart.setUTCDate(weekStart.getUTCDate() - weekday);
    const day = weekStart.toISOString().slice(0, 10);

    const llm = app.get<FakeLlmProvider>(LLM_PROVIDER);
    llm.queueTurn({
      content: JSON.stringify({
        weekStart: day,
        title: 'برنامه آزمونی',
        rationale: 'بر اساس نقاط ضعف',
        items: [
          {
            day,
            subject: 'math',
            topic: 'معادله درجه دو',
            title: 'مرور معادله',
            durationMinutes: 45,
          },
        ],
      }),
    });

    const generated = await inject('POST', `${API}/study/plans/generate`, {
      token: accessToken,
      payload: { weekStart: day, dailyMinutes: 60 },
    });
    expect(generated.statusCode).toBe(200);
    const draft = JSON.parse(generated.payload) as {
      id: string;
      status: string;
      fallback: boolean;
      items: Array<{ id: string; durationMinutes: number }>;
    };
    expect(draft.status).toBe('draft');
    expect(draft.fallback).toBe(false);
    expect(draft.items).toHaveLength(1);

    const patched = await inject('PATCH', `${API}/study/plans/${draft.id}`, {
      token: accessToken,
      payload: {
        items: [
          {
            id: draft.items[0].id,
            day,
            subject: 'math',
            title: 'مرور اصلاحشده',
            durationMinutes: 30,
          },
        ],
      },
    });
    expect(patched.statusCode).toBe(200);

    const applied = await inject(
      'POST',
      `${API}/study/plans/${draft.id}/apply`,
      { token: accessToken },
    );
    expect(applied.statusCode).toBe(200);
    expect(JSON.parse(applied.payload)).toMatchObject({ status: 'active' });

    const again = await inject('POST', `${API}/study/plans/${draft.id}/apply`, {
      token: accessToken,
    });
    expect(again.statusCode).toBe(200);

    const tasks = await inject('GET', `${API}/tasks`, { token: accessToken });
    expect(tasks.statusCode).toBe(200);
    const taskBody = JSON.parse(tasks.payload) as {
      items: Array<{ title: string }>;
    };
    expect(
      taskBody.items.filter((task) => task.title === 'مرور اصلاحشده'),
    ).toHaveLength(1);

    const otherEmail = `e2e-other-plan-${randomUUID()}@novis.test`;
    const otherRegister = await inject('POST', `${API}/auth/register`, {
      payload: {
        email: otherEmail,
        password: 'ci-pass-1234',
        fullName: 'دانشآموز دیگری',
        role: 'student',
        acceptedTerms: true,
        parentalConsent: true,
      },
    });
    expect(otherRegister.statusCode).toBe(201);
    const otherToken = (JSON.parse(otherRegister.payload) as AuthBody)
      .accessToken;
    const denied = await inject('GET', `${API}/study/plans/${draft.id}`, {
      token: otherToken,
    });
    expect(denied.statusCode).toBe(404);
  }, 60_000);

  it('opens a demo support thread, replies, reads and hides it from others', async () => {
    const supportEmail = `e2e-support-${randomUUID()}@novis.test`;
    const registered = await inject('POST', `${API}/auth/register`, {
      payload: {
        email: supportEmail,
        password: 'ci-pass-1234',
        fullName: 'پشتیبانی آزمون',
        role: 'teacher',
        acceptedTerms: true,
      },
    });
    expect(registered.statusCode).toBe(201);
    await app.get(PrismaService).user.update({
      where: { email: supportEmail },
      data: { role: 'platform_admin' },
    });

    const opened = await inject('POST', `${API}/messaging/threads`, {
      token: accessToken,
      payload: {},
    });
    expect(opened.statusCode).toBe(201);
    const threadId = (JSON.parse(opened.payload) as { thread: { id: string } })
      .thread.id;

    const again = await inject('POST', `${API}/messaging/threads`, {
      token: accessToken,
      payload: {},
    });
    expect(again.statusCode).toBe(200);
    expect(
      (JSON.parse(again.payload) as { thread: { id: string } }).thread.id,
    ).toBe(threadId);

    const sent = await inject(
      'POST',
      `${API}/messaging/threads/${threadId}/messages`,
      { token: accessToken, payload: { content: 'سوال من درباره مشتق است' } },
    );
    expect(sent.statusCode).toBe(201);

    const reply = await inject(
      'POST',
      `${API}/messaging/threads/${threadId}/simulate-reply`,
      { token: accessToken, payload: { content: 'پاسخ دمو' } },
    );
    expect(reply.statusCode).toBe(201);

    const messages = await inject(
      'GET',
      `${API}/messaging/threads/${threadId}/messages`,
      { token: accessToken },
    );
    expect(messages.statusCode).toBe(200);
    const body = JSON.parse(messages.payload) as Array<{ content: string }>;
    expect(body.map((message) => message.content)).toEqual(
      expect.arrayContaining(['پاسخ دمو']),
    );

    const read = await inject(
      'POST',
      `${API}/messaging/threads/${threadId}/read`,
      { token: accessToken },
    );
    expect(read.statusCode).toBe(200);
    expect(JSON.parse(read.payload)).toMatchObject({ unreadCount: 0 });

    const otherEmail = `e2e-other-message-${randomUUID()}@novis.test`;
    const otherRegister = await inject('POST', `${API}/auth/register`, {
      payload: {
        email: otherEmail,
        password: 'ci-pass-1234',
        fullName: 'دانشآموز بیگانه',
        role: 'student',
        acceptedTerms: true,
        parentalConsent: true,
      },
    });
    expect(otherRegister.statusCode).toBe(201);
    const otherToken = (JSON.parse(otherRegister.payload) as AuthBody)
      .accessToken;
    const hidden = await inject(
      'GET',
      `${API}/messaging/threads/${threadId}/messages`,
      { token: otherToken },
    );
    expect(hidden.statusCode).toBe(404);
  }, 60_000);

  it('serves an honest rank estimate and a Persian report card PDF', async () => {
    await app.get(PrismaService).rankBenchmark.upsert({
      where: {
        year_track_traz: { year: 1404, track: 'math-physics', traz: 10000 },
      },
      create: {
        year: 1404,
        track: 'math-physics',
        traz: 10000,
        rank: 1000,
        source: 'illustrative',
      },
      update: { rank: 1000 },
    });

    const estimate = await inject('GET', `${API}/dashboard/student/estimate`, {
      token: accessToken,
    });
    expect(estimate.statusCode).toBe(200);
    const estimateBody = JSON.parse(estimate.payload) as {
      enabled: boolean;
      reason?: string;
    };
    expect(estimateBody.enabled === false ? estimateBody.reason : 'ok').toMatch(
      /insufficient_data|ok/,
    );

    const card = await inject(
      'GET',
      `${API}/reports/report-card/${createdUserId}`,
      {
        token: accessToken,
      },
    );
    expect(card.statusCode).toBe(200);
    expect(JSON.parse(card.payload)).toMatchObject({
      student: { id: createdUserId },
    });

    const pdf = await inject(
      'GET',
      `${API}/reports/report-card/${createdUserId}/pdf`,
      { token: accessToken },
    );
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(pdf.rawPayload.slice(0, 4).toString()).toBe('%PDF');

    const denied = await inject(
      'GET',
      `${API}/reports/report-card/${randomUUID()}`,
      { token: accessToken },
    );
    expect(denied.statusCode).toBe(403);
  }, 60_000);

  // #23: 8-char invite codes, per-parent guessing lock, and student approval
  // before any child data is visible to the parent.
  it('links a parent only after student approval and locks invite guessing (#23)', async () => {
    // Distinct source IPs: the suite-wide register throttle (10/60s per IP)
    // is already saturated by earlier tests on the shared inject IP.
    const studentIp = '203.0.113.71';
    const guesserIp = '203.0.113.72';
    const parentIp = '203.0.113.73';
    const studentEmail = `e2e-invite-student-${randomUUID()}@novis.test`;
    const studentRegistered = await inject('POST', `${API}/auth/register`, {
      ip: studentIp,
      payload: {
        email: studentEmail,
        password: 'ci-pass-1234',
        fullName: 'دانش‌آموز دعوت',
        role: 'student',
        acceptedTerms: true,
        parentalConsent: true,
      },
    });
    expect(studentRegistered.statusCode).toBe(201);
    const studentBody = JSON.parse(studentRegistered.payload) as AuthBody;
    const studentToken = studentBody.accessToken;
    const studentId = studentBody.user.id;

    const onboarding = await inject('PATCH', `${API}/me`, {
      token: studentToken,
      payload: {
        fullName: 'دانش‌آموز دعوت',
        grade: 9,
        subjects: ['math'],
      },
    });
    expect(onboarding.statusCode).toBe(200);
    const inviteCode = (
      JSON.parse(onboarding.payload) as {
        student: { inviteCode: string };
      }
    ).student.inviteCode;
    expect(inviteCode).toMatch(/^NOVIS-[A-Z0-9]{8}$/);

    async function registerParent(tag: string, ip: string) {
      const registered = await inject('POST', `${API}/auth/register`, {
        ip,
        payload: {
          email: `e2e-invite-${tag}-${randomUUID()}@novis.test`,
          password: 'ci-pass-1234',
          fullName: 'ولی آزمون',
          role: 'parent',
          acceptedTerms: true,
        },
      });
      expect(registered.statusCode).toBe(201);
      return (JSON.parse(registered.payload) as AuthBody).accessToken;
    }

    const guessingToken = await registerParent('guesser', guesserIp);
    for (let i = 0; i < 5; i += 1) {
      const wrong = await inject('PATCH', `${API}/me`, {
        token: guessingToken,
        payload: { fullName: 'ولی آزمون', childInviteCode: 'NOVIS-ZZZZZZZZ' },
      });
      expect(wrong.statusCode).toBe(404);
      expect(JSON.parse(wrong.payload)).toMatchObject({
        code: 'INVITE_NOT_FOUND',
      });
    }
    const sixth = await inject('PATCH', `${API}/me`, {
      token: guessingToken,
      payload: { fullName: 'ولی آزمون', childInviteCode: inviteCode },
    });
    expect(sixth.statusCode).toBe(429);
    expect(JSON.parse(sixth.payload)).toMatchObject({
      code: 'TOO_MANY_ATTEMPTS',
    });

    const parentToken = await registerParent('parent', parentIp);
    const linked = await inject('PATCH', `${API}/me`, {
      token: parentToken,
      payload: { fullName: 'ولی آزمون', childInviteCode: inviteCode },
    });
    expect(linked.statusCode).toBe(200);

    const children = await inject('GET', `${API}/me/children`, {
      token: parentToken,
    });
    expect(children.statusCode).toBe(200);
    const childList = JSON.parse(children.payload) as Array<{
      id: string;
      linkId: string;
      email: string | null;
      inviteCode: string | null;
      verifiedAt: string | null;
    }>;
    expect(childList).toHaveLength(1);
    expect(childList[0]?.id).toBe(studentId);
    expect(childList[0]?.verifiedAt).toBeNull();
    // Pending summary withholds child email + invite code (review fix).
    expect(childList[0]?.email).toBeNull();
    expect(childList[0]?.inviteCode).toBeNull();
    const linkId = childList[0].linkId;

    // Pending link: report card stays hidden (404 anti-enumeration, the
    // existing requireLinkedChild convention) until the student approves.
    const pendingCard = await inject(
      'GET',
      `${API}/reports/report-card/${studentId}`,
      { token: parentToken },
    );
    expect(pendingCard.statusCode).toBe(404);

    const requests = await inject('GET', `${API}/me/parent-requests`, {
      token: studentToken,
    });
    expect(requests.statusCode).toBe(200);
    const pendingList = JSON.parse(requests.payload) as Array<{
      linkId: string;
    }>;
    expect(pendingList.map((link) => link.linkId)).toContain(linkId);

    const byParent = await inject(
      'POST',
      `${API}/me/children/${linkId}/approve`,
      { token: parentToken },
    );
    expect(byParent.statusCode).toBe(403);

    const approved = await inject(
      'POST',
      `${API}/me/children/${linkId}/approve`,
      { token: studentToken },
    );
    expect(approved.statusCode).toBe(200);
    const approvedBody = JSON.parse(approved.payload) as {
      verifiedAt: string | null;
    };
    expect(approvedBody.verifiedAt).toBeTruthy();

    // After approval the full summary (email + invite code) is visible.
    const verifiedChildren = await inject('GET', `${API}/me/children`, {
      token: parentToken,
    });
    expect(verifiedChildren.statusCode).toBe(200);
    const verifiedChildList = JSON.parse(verifiedChildren.payload) as Array<{
      email: string | null;
      inviteCode: string | null;
    }>;
    expect(verifiedChildList[0]).toMatchObject({
      email: studentEmail,
      inviteCode,
    });

    const card = await inject(
      'GET',
      `${API}/reports/report-card/${studentId}`,
      { token: parentToken },
    );
    expect(card.statusCode).toBe(200);
    expect(JSON.parse(card.payload)).toMatchObject({
      student: { id: studentId },
    });
  }, 60_000);

  it('searches, renames and archives conversations without breaking the list', async () => {
    const created = await inject('POST', `${API}/conversations`, {
      token: accessToken,
      payload: { subject: 'math', firstMessage: 'جستجوی ویژه ۱۲۳' },
    });
    expect(created.statusCode).toBe(201);
    const id = (JSON.parse(created.payload) as { id: string }).id;

    const legacy = await inject('GET', `${API}/conversations`, {
      token: accessToken,
    });
    expect(Array.isArray(JSON.parse(legacy.payload))).toBe(true);

    const searched = await inject(
      'GET',
      `${API}/conversations?q=${encodeURIComponent('جستجوی ویژه')}`,
      { token: accessToken },
    );
    expect(searched.statusCode).toBe(200);
    const body = JSON.parse(searched.payload) as {
      items: Array<{ id: string }>;
      total: number;
    };
    expect(body.items.some((item) => item.id === id)).toBe(true);
    expect(body.total).toBeGreaterThanOrEqual(1);

    const renamed = await inject('PATCH', `${API}/conversations/${id}`, {
      token: accessToken,
      payload: { title: 'گفتگوی تغییرنامشته' },
    });
    expect(renamed.statusCode).toBe(200);
    expect(JSON.parse(renamed.payload)).toMatchObject({
      title: 'گفتگوی تغییرنامشته',
    });

    const archived = await inject('PATCH', `${API}/conversations/${id}`, {
      token: accessToken,
      payload: { archived: true },
    });
    expect(archived.statusCode).toBe(200);

    const activeList = await inject('GET', `${API}/conversations`, {
      token: accessToken,
    });
    expect(
      (JSON.parse(activeList.payload) as Array<{ id: string }>).some(
        (item) => item.id === id,
      ),
    ).toBe(false);

    const archivedList = await inject(
      'GET',
      `${API}/conversations?archived=true`,
      { token: accessToken },
    );
    expect(
      (
        JSON.parse(archivedList.payload) as {
          items: Array<{ id: string }>;
        }
      ).items.some((item) => item.id === id),
    ).toBe(true);
  }, 60_000);

  // #140: the harness now shares main.ts's bootstrap pipeline, so a real
  // multipart request must parse. Without registerMultipart in configureApp
  // this inject fails (no `request.file()`), which is the drift we guard.
  it('uploads a homework photo as multipart through the shared bootstrap', async () => {
    const conversation = await inject('POST', `${API}/conversations`, {
      token: accessToken,
      payload: { subject: 'math' },
    });
    expect(conversation.statusCode).toBe(201);
    const conversationId = (JSON.parse(conversation.payload) as { id: string })
      .id;

    const image = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from('novis-e2e-homework'),
    ]);
    const boundary = `----novis-e2e-${randomUUID()}`;
    const body = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="homework.png"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      image,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const uploaded = await app.inject({
      method: 'POST',
      url: `${API}/conversations/${conversationId}/attachments`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload: body,
    });
    expect(uploaded.statusCode).toBe(201);
    const attachment = JSON.parse(uploaded.payload) as {
      id: string;
      mime: string;
      sizeBytes: number;
      signedUrl: string;
    };
    expect(attachment.mime).toBe('image/png');
    expect(attachment.sizeBytes).toBe(image.length);
    expect(attachment.signedUrl).toContain('homework/');
    expect(attachment.signedUrl).toContain(conversationId);
  }, 60_000);
});

function tokenFromMail(mailer: InMemoryMailer, path: string): string {
  const blob = mailer.sent.map((item) => item.text).join('\n');
  const match = blob.match(new RegExp(`${path}\\?token=([^\\s]+)`));
  if (!match?.[1]) {
    throw new Error(
      `No ${path} token in mailer (${mailer.sent.length} messages)`,
    );
  }
  return decodeURIComponent(match[1]);
}
