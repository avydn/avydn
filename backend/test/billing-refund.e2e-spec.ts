import { randomUUID } from 'crypto';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { MAILER } from '../src/modules/mail/domain/mailer';
import { InMemoryMailer } from '../src/modules/mail/testing/in-memory.mailer';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../src/modules/billing/infrastructure/payment/payment.gateway';

const API = '/api/v1';
// Refund idempotency keys are unique per run: the e2e database persists
// between runs and a replayed key from an earlier run belongs to another user.
const RUN = randomUUID().slice(0, 8);

type AuthBody = {
  accessToken: string;
  user: { id: string; role: string; email: string };
};

type RefundBody = {
  id: string;
  paymentId: string;
  subscriptionId: string | null;
  amountToman: number;
  reason: string | null;
  status: string;
  reviewReason: string | null;
  gatewayRefundRef: string | null;
};

type Account = { email: string; token: string; userId: string };

/**
 * #6 sandbox verification: the refund lifecycle over real HTTP against the
 * full Nest app with the non-prod fake gateway (owner decision Channel A).
 * No Zarinpal merchant/token is involved: the fake gateway implements
 * refundPayment for development/test exactly like the real one's contract,
 * so the request -> admin review -> gateway execution -> finalize wiring,
 * the exactly-once claim and the eligibility re-check are all exercised
 * end-to-end against PostgreSQL. The live Zarinpal sandbox call itself stays
 * an owner/ops item (issue #6 comment, PR #51).
 */
describe('Billing refund lifecycle over HTTP with the fake gateway (#6)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let gateway: PaymentGateway;
  let refundSpy: jest.SpyInstance;
  let admin: Account;
  let payerA: Account;
  let payerB: Account;
  let payerC: Account;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter({ logger: false }),
    );
    await configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    prisma = app.get(PrismaService);
    gateway = app.get<PaymentGateway>(PAYMENT_GATEWAY);
    refundSpy = jest.spyOn(gateway, 'refundPayment');

    admin = await register('teacher', '203.0.113.201');
    payerA = await register('student', '203.0.113.202');
    payerB = await register('student', '203.0.113.203');
    payerC = await register('student', '203.0.113.204');
    await verifyEmail(admin);
    await verifyEmail(payerA);
    await verifyEmail(payerB);
    await verifyEmail(payerC);

    // Support review is the existing platform_admin role (#6 decision).
    await prisma.user.update({
      where: { id: admin.userId },
      data: { role: 'platform_admin' },
    });
  }, 60_000);

  afterAll(async () => {
    refundSpy.mockRestore();
    await app.close();
  });

  async function inject(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    options?: {
      token?: string;
      payload?: Record<string, unknown>;
      /** Distinct source IP so registrations dodge the shared throttle. */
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

  async function register(
    role: 'student' | 'teacher',
    ip: string,
  ): Promise<Account> {
    const email = `e2e-refund-${role}-${randomUUID()}@novis.test`;
    const response = await inject('POST', `${API}/auth/register`, {
      ip,
      payload: {
        email,
        password: 'ci-pass-1234',
        fullName: 'آزمون استرداد',
        role,
        acceptedTerms: true,
        ...(role === 'student' ? { parentalConsent: true } : {}),
      },
    });
    expect(response.statusCode).toBe(201);
    const body = JSON.parse(response.payload) as AuthBody;
    return { email, token: body.accessToken, userId: body.user.id };
  }

  async function verifyEmail(account: Account): Promise<void> {
    const mailer = app.get<InMemoryMailer>(MAILER);
    const mail = [...mailer.sent]
      .reverse()
      .find(
        (item) =>
          item.to === account.email &&
          item.text.includes('/verify-email?token='),
      );
    expect(mail).toBeDefined();
    const match = mail?.text.match(/\/verify-email\?token=([^\s]+)/);
    expect(match?.[1]).toBeTruthy();
    const verified = await inject('POST', `${API}/auth/email/verify`, {
      payload: { token: decodeURIComponent(match?.[1] ?? '') },
    });
    expect(verified.statusCode).toBe(200);
  }

  /** Real sandbox path: checkout + POST /billing/sandbox/complete. */
  async function buyMonthly(account: Account): Promise<string> {
    const checkout = await inject('POST', `${API}/billing/checkout`, {
      token: account.token,
      payload: { planCode: 'student_monthly', acceptedTerms: true },
    });
    expect(checkout.statusCode).toBe(201);
    const { paymentId } = JSON.parse(checkout.payload) as {
      paymentId: string;
    };
    const settled = await inject('POST', `${API}/billing/sandbox/complete`, {
      token: account.token,
      payload: { paymentId },
    });
    expect(settled.statusCode).toBe(200);
    expect(JSON.parse(settled.payload)).toMatchObject({
      status: 'paid',
      paymentId,
      planCode: 'student_monthly',
    });
    return paymentId;
  }

  async function requestRefund(
    account: Account,
    paymentId: string,
    idempotencyKey: string,
  ): Promise<RefundBody> {
    const response = await inject('POST', `${API}/billing/refunds`, {
      token: account.token,
      payload: {
        paymentId,
        reason: 'انصراف از ادامه اشتراک',
        idempotencyKey,
      },
    });
    expect(response.statusCode).toBe(201);
    return JSON.parse(response.payload) as RefundBody;
  }

  it('refunds once: payer requests, admin approves, fake gateway executes, re-approve is a no-op', async () => {
    const paymentId = await buyMonthly(payerA);

    const subscription = await inject('GET', `${API}/billing/subscription`, {
      token: payerA.token,
    });
    expect(subscription.statusCode).toBe(200);
    expect(JSON.parse(subscription.payload)).toMatchObject({
      planCode: 'student_monthly',
      status: 'active',
      dailyQuestionLimit: 50,
    });

    const requested = await requestRefund(
      payerA,
      paymentId,
      `issue-6-e2e-refund-a-${RUN}`,
    );
    expect(requested).toMatchObject({
      paymentId,
      amountToman: 700_000,
      status: 'pending_review',
      gatewayRefundRef: null,
    });
    expect(requested.subscriptionId).toBeTruthy();

    // Payer sees their own request.
    const mine = await inject('GET', `${API}/billing/refunds`, {
      token: payerA.token,
    });
    expect(mine.statusCode).toBe(200);
    expect(
      (JSON.parse(mine.payload) as RefundBody[]).map((item) => item.id),
    ).toContain(requested.id);

    // Only platform_admin (support) may review.
    const payerApprove = await inject(
      'POST',
      `${API}/billing/admin/refunds/${requested.id}/approve`,
      { token: payerA.token },
    );
    expect(payerApprove.statusCode).toBe(403);
    expect(JSON.parse(payerApprove.payload)).toMatchObject({
      code: 'FORBIDDEN',
    });
    const payerList = await inject('GET', `${API}/billing/admin/refunds`, {
      token: payerA.token,
    });
    expect(payerList.statusCode).toBe(403);

    const queue = await inject('GET', `${API}/billing/admin/refunds`, {
      token: admin.token,
    });
    expect(queue.statusCode).toBe(200);
    expect(
      (JSON.parse(queue.payload) as RefundBody[]).map((item) => item.id),
    ).toContain(requested.id);

    const callsBefore = refundSpy.mock.calls.length;
    const approved = await inject(
      'POST',
      `${API}/billing/admin/refunds/${requested.id}/approve`,
      { token: admin.token },
    );
    // POST defaults to 201 in Nest; the controller documents 200 via
    // @ApiOkResponse but does not set @HttpCode(200) (flagged to the
    // orchestrator in the #6 evidence comment).
    expect(approved.statusCode).toBe(201);
    const approvedBody = JSON.parse(approved.payload) as RefundBody;
    expect(approvedBody.status).toBe('refunded');
    expect(approvedBody.gatewayRefundRef).toMatch(/^FAKE-REFUND-/);

    // The gateway got the original authority, the full amount in rial and
    // the request idempotency key exactly once.
    expect(refundSpy.mock.calls.length).toBe(callsBefore + 1);
    expect(refundSpy).toHaveBeenLastCalledWith({
      authority: `fake:${paymentId}`,
      amountRial: 7_000_000,
      idempotencyKey: `issue-6-e2e-refund-a-${RUN}`,
    });

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
    });
    expect(payment?.status).toBe('refunded');
    const canceled = await prisma.subscription.findUnique({
      where: { id: requested.subscriptionId ?? '' },
    });
    expect(canceled?.status).toBe('canceled');

    // Entitlement drops back to the free tier immediately.
    const afterSubscription = await inject(
      'GET',
      `${API}/billing/subscription`,
      { token: payerA.token },
    );
    expect(afterSubscription.statusCode).toBe(200);
    expect(JSON.parse(afterSubscription.payload)).toMatchObject({
      status: 'expired',
      dailyQuestionLimit: 10,
    });
    const quota = await inject('GET', `${API}/billing/quota`, {
      token: payerA.token,
    });
    expect(quota.statusCode).toBe(200);
    expect(
      (JSON.parse(quota.payload) as { dailyQuestionLimit: number })
        .dailyQuestionLimit,
    ).toBe(10);

    // Idempotent second approval: same settled request, no second gateway call.
    const again = await inject(
      'POST',
      `${API}/billing/admin/refunds/${requested.id}/approve`,
      { token: admin.token },
    );
    expect(again.statusCode).toBe(201);
    expect(JSON.parse(again.payload)).toMatchObject({
      id: requested.id,
      status: 'refunded',
      gatewayRefundRef: approvedBody.gatewayRefundRef,
    });
    expect(refundSpy.mock.calls.length).toBe(callsBefore + 1);
  }, 60_000);

  it('re-checks eligibility at approval: use after the request auto-rejects and never refunds', async () => {
    const paymentId = await buyMonthly(payerB);
    const requested = await requestRefund(
      payerB,
      paymentId,
      `issue-6-e2e-refund-b-${RUN}`,
    );
    expect(requested.status).toBe('pending_review');

    // Meaningful use after payment, while the request waits for review.
    const study = await inject('POST', `${API}/study/sessions`, {
      token: payerB.token,
      payload: {
        subject: 'math',
        startedAt: new Date().toISOString(),
        durationMinutes: 20,
        source: 'manual',
      },
    });
    expect(study.statusCode).toBe(201);

    const callsBefore = refundSpy.mock.calls.length;
    const approve = await inject(
      'POST',
      `${API}/billing/admin/refunds/${requested.id}/approve`,
      { token: admin.token },
    );
    expect(approve.statusCode).toBe(400);
    expect(JSON.parse(approve.payload)).toMatchObject({
      code: 'REFUND_NOT_ELIGIBLE',
    });
    expect(refundSpy.mock.calls.length).toBe(callsBefore);

    const row = await prisma.refundRequest.findUnique({
      where: { id: requested.id },
    });
    expect(row?.status).toBe('rejected');
    expect(row?.reviewReason).toContain('استفاده');
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
    });
    expect(payment?.status).toBe('paid');
    const subscription = await prisma.subscription.findUnique({
      where: { id: requested.subscriptionId ?? '' },
    });
    expect(subscription?.status).toBe('active');
  }, 60_000);

  it('rejects with a mandatory reason and never refunds the payment', async () => {
    const paymentId = await buyMonthly(payerC);
    const requested = await requestRefund(
      payerC,
      paymentId,
      `issue-6-e2e-refund-c-${RUN}`,
    );

    const missingReason = await inject(
      'POST',
      `${API}/billing/admin/refunds/${requested.id}/reject`,
      { token: admin.token, payload: {} },
    );
    expect(missingReason.statusCode).toBe(400);
    const blankReason = await inject(
      'POST',
      `${API}/billing/admin/refunds/${requested.id}/reject`,
      { token: admin.token, payload: { reason: '   ' } },
    );
    expect(blankReason.statusCode).toBe(400);

    const callsBefore = refundSpy.mock.calls.length;
    const rejected = await inject(
      'POST',
      `${API}/billing/admin/refunds/${requested.id}/reject`,
      {
        token: admin.token,
        payload: { reason: 'خارج از سیاست استرداد' },
      },
    );
    expect(rejected.statusCode).toBe(201);
    expect(JSON.parse(rejected.payload)).toMatchObject({
      id: requested.id,
      status: 'rejected',
      reviewReason: 'خارج از سیاست استرداد',
    });

    // The payer sees the rejection reason.
    const mine = await inject('GET', `${API}/billing/refunds`, {
      token: payerC.token,
    });
    const mineRow = (JSON.parse(mine.payload) as RefundBody[]).find(
      (item) => item.id === requested.id,
    );
    expect(mineRow).toMatchObject({
      status: 'rejected',
      reviewReason: 'خارج از سیاست استرداد',
    });

    // No refund happened: payment and subscription untouched, gateway idle.
    expect(refundSpy.mock.calls.length).toBe(callsBefore);
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
    });
    expect(payment?.status).toBe('paid');
    const subscription = await prisma.subscription.findUnique({
      where: { id: requested.subscriptionId ?? '' },
    });
    expect(subscription?.status).toBe('active');

    // A rejected request cannot be approved later.
    const approve = await inject(
      'POST',
      `${API}/billing/admin/refunds/${requested.id}/approve`,
      { token: admin.token },
    );
    expect(approve.statusCode).toBe(409);
    expect(JSON.parse(approve.payload)).toMatchObject({ code: 'CONFLICT' });
    expect(refundSpy.mock.calls.length).toBe(callsBefore);
  }, 60_000);
});
