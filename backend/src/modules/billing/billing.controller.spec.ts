import {
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
import { GetUserContactUseCase } from '../profile/application/get-user-contact.use-case';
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
import { BillingFacade } from './application/billing.facade';
import { CompletePaymentUseCase } from './application/complete-payment.use-case';
import { CompleteSandboxPaymentUseCase } from './application/complete-sandbox-payment.use-case';
import { SendExpiryRemindersUseCase } from './application/send-expiry-reminders.use-case';
import { GetEntitlementUseCase } from './application/get-entitlement.use-case';
import { GetLatestReceiptUseCase } from './application/get-latest-receipt.use-case';
import { GetQuotaEntitlementUseCase } from './application/get-quota-entitlement.use-case';
import { GetSubscriptionUseCase } from './application/get-subscription.use-case';
import { ListPlansUseCase } from './application/list-plans.use-case';
import { StartCheckoutUseCase } from './application/start-checkout.use-case';
import {
  ListMyRefundRequestsUseCase,
  ListRefundRequestsForAdminUseCase,
} from './application/list-refund-requests.use-cases';
import { RequestRefundUseCase } from './application/request-refund.use-case';
import {
  ApproveRefundUseCase,
  RejectRefundUseCase,
} from './application/review-refund.use-cases';
import { BillingSandboxController } from './billing-sandbox.controller';
import { BillingWebhookController } from './billing-webhook.controller';
import { BillingController } from './billing.controller';
import { BILLING_REPOSITORY } from './infrastructure/persistence/billing.repository';
import { FakePaymentGateway } from './infrastructure/payment/fake.gateway';
import { PAYMENT_GATEWAY } from './infrastructure/payment/payment.gateway';
import { InMemoryBillingRepository } from './testing/in-memory-billing.repository';
import { MAILER } from '../mail/domain/mailer';
import { InMemoryMailer } from '../mail/testing/in-memory.mailer';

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

describe('BillingController (http)', () => {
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

    const config = {
      get: (key: string) =>
        ({
          'app.nodeEnv': 'test',
          'app.apiPrefix': 'api/v1',
          'app.billing.provider': 'fake',
          'app.billing.apiPublicUrl': 'http://localhost:3001',
          'app.billing.appPublicUrl': 'http://localhost:3000',
        })[key],
      getOrThrow: (key: string) => {
        const value = config.get(key);
        if (value == null) throw new Error(`missing ${key}`);
        return value;
      },
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [
        BillingController,
        BillingWebhookController,
        BillingSandboxController,
      ],
      providers: [
        { provide: BILLING_REPOSITORY, useClass: InMemoryBillingRepository },
        {
          provide: PAYMENT_GATEWAY,
          useValue: new FakePaymentGateway('http://localhost:3001', 'api/v1'),
        },
        { provide: PROFILE_REPOSITORY, useValue: profiles },
        { provide: ConfigService, useValue: config },
        GetMyProfileUseCase,
        UpdateMyProfileUseCase,
        GetMyChildrenUseCase,
        GetStudentSnapshotUseCase,
        ListCohortStudentIdsUseCase,
        RequireLinkedChildUseCase,
        GetStudyTargetUseCase,
        UpdateStudyTargetUseCase,
        GetUserContactUseCase,
        ProfileFacade,
        ListPlansUseCase,
        StartCheckoutUseCase,
        GetEntitlementUseCase,
        GetSubscriptionUseCase,
        GetQuotaEntitlementUseCase,
        GetLatestReceiptUseCase,
        CompletePaymentUseCase,
        CompleteSandboxPaymentUseCase,
        SendExpiryRemindersUseCase,
        RequestRefundUseCase,
        ListMyRefundRequestsUseCase,
        ListRefundRequestsForAdminUseCase,
        ApproveRefundUseCase,
        RejectRefundUseCase,
        BillingFacade,
        { provide: MAILER, useClass: InMemoryMailer },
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

  it('GET /billing/plans requires auth', async () => {
    const response = await app.inject({ method: 'GET', url: '/billing/plans' });
    expect(response.statusCode).toBe(401);
  });

  it('lists plans, checks out, completes via webhook twice, and shows subscription', async () => {
    const plans = await app.inject({
      method: 'GET',
      url: '/billing/plans',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(plans.statusCode).toBe(200);
    expect(JSON.parse(plans.payload)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'student_monthly',
          amountToman: 700_000,
          dailyQuestionLimit: 50,
        }),
      ]),
    );

    const checkout = await app.inject({
      method: 'POST',
      url: '/billing/checkout',
      headers: { authorization: STUDENT_HEADER },
      payload: { planCode: 'student_monthly', acceptedTerms: true },
    });
    expect(checkout.statusCode).toBe(201);
    const checkoutBody = JSON.parse(checkout.payload) as {
      authority: string;
      paymentId: string;
      provider: string;
    };
    expect(checkoutBody.provider).toBe('fake');

    const first = await app.inject({
      method: 'POST',
      url: '/billing/webhooks/zarinpal',
      payload: { authority: checkoutBody.authority, status: 'OK' },
    });
    expect(first.statusCode).toBe(200);
    expect(JSON.parse(first.payload)).toMatchObject({
      ok: true,
      alreadyProcessed: false,
      status: 'paid',
      outcome: 'paid',
    });

    const second = await app.inject({
      method: 'POST',
      url: '/billing/webhooks/zarinpal',
      payload: { authority: checkoutBody.authority, status: 'OK' },
    });
    expect(second.statusCode).toBe(200);
    expect(JSON.parse(second.payload)).toMatchObject({
      ok: true,
      alreadyProcessed: true,
      outcome: 'already_processed',
    });

    const subscription = await app.inject({
      method: 'GET',
      url: '/billing/subscription',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(JSON.parse(subscription.payload)).toMatchObject({
      planCode: 'student_monthly',
      status: 'active',
      dailyQuestionLimit: 50,
    });

    const quota = await app.inject({
      method: 'GET',
      url: '/billing/quota',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(JSON.parse(quota.payload)).toMatchObject({
      planCode: 'student_monthly',
      dailyQuestionLimit: 50,
      status: 'active',
      expiringSoon: false,
    });

    const receipt = await app.inject({
      method: 'GET',
      url: '/billing/receipt',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(receipt.statusCode).toBe(200);
    expect(JSON.parse(receipt.payload)).toMatchObject({
      receipt: {
        planCode: 'student_monthly',
        planNameFa: 'پلن دانش‌آموز ماهانه',
        amountToman: 700_000,
        authority: checkoutBody.authority,
        paymentId: checkoutBody.paymentId,
      },
    });
    const receiptBody = JSON.parse(receipt.payload) as {
      receipt: { refId: string | null; paidAt: string };
    };
    expect(receiptBody.receipt.refId).toBeTruthy();
    expect(receiptBody.receipt.paidAt).toMatch(/^\d{4}-/);
  });

  it('redirects cancelled, missing-authority, and duplicate callbacks to distinct outcomes', async () => {
    const checkout = await app.inject({
      method: 'POST',
      url: '/billing/checkout',
      headers: { authorization: STUDENT_HEADER },
      payload: { planCode: 'student_monthly', acceptedTerms: true },
    });
    const checkoutBody = JSON.parse(checkout.payload) as { authority: string };

    const missing = await app.inject({
      method: 'GET',
      url: '/billing/callback/zarinpal',
    });
    expect(missing.statusCode).toBe(302);
    expect(String(missing.headers.location)).toContain(
      'outcome=missing_authority',
    );

    const unknown = await app.inject({
      method: 'GET',
      url: '/billing/callback/zarinpal?Authority=missing-token&Status=OK',
    });
    expect(unknown.statusCode).toBe(302);
    expect(String(unknown.headers.location)).toContain('outcome=not_found');

    const cancelled = await app.inject({
      method: 'GET',
      url: `/billing/callback/zarinpal?Authority=${encodeURIComponent(checkoutBody.authority)}&Status=NOK`,
    });
    expect(cancelled.statusCode).toBe(302);
    expect(String(cancelled.headers.location)).toContain('outcome=cancelled');

    const failedReceipt = await app.inject({
      method: 'GET',
      url: '/billing/receipt',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(JSON.parse(failedReceipt.payload)).toEqual({ receipt: null });

    const paidCheckout = await app.inject({
      method: 'POST',
      url: '/billing/checkout',
      headers: { authorization: STUDENT_HEADER },
      payload: { planCode: 'student_yearly', acceptedTerms: true },
    });
    const paidBody = JSON.parse(paidCheckout.payload) as { authority: string };
    await app.inject({
      method: 'POST',
      url: '/billing/webhooks/zarinpal',
      payload: { authority: paidBody.authority, status: 'OK' },
    });
    const duplicate = await app.inject({
      method: 'GET',
      url: `/billing/callback/zarinpal?Authority=${encodeURIComponent(paidBody.authority)}&Status=OK`,
    });
    expect(duplicate.statusCode).toBe(302);
    expect(String(duplicate.headers.location)).toContain(
      'outcome=already_processed',
    );
  });

  it('completes a fake payment through sandbox/complete', async () => {
    const checkout = await app.inject({
      method: 'POST',
      url: '/billing/checkout',
      headers: { authorization: STUDENT_HEADER },
      payload: { planCode: 'student_yearly', acceptedTerms: true },
    });
    const body = JSON.parse(checkout.payload) as { paymentId: string };

    const completed = await app.inject({
      method: 'POST',
      url: '/billing/sandbox/complete',
      headers: { authorization: STUDENT_HEADER },
      payload: { paymentId: body.paymentId },
    });
    expect(completed.statusCode).toBe(200);
    expect(JSON.parse(completed.payload)).toMatchObject({
      ok: true,
      planCode: 'student_yearly',
      subscription: { dailyQuestionLimit: 50, status: 'active' },
      receipt: {
        planCode: 'student_yearly',
        amountToman: 5_000_000,
        paymentId: body.paymentId,
      },
    });
  });

  it('does not expose sandbox/complete when production controllers are loaded', async () => {
    await app.close();
    const productionModule = await Test.createTestingModule({
      controllers: [BillingController, BillingWebhookController],
      providers: [
        { provide: BILLING_REPOSITORY, useClass: InMemoryBillingRepository },
        {
          provide: PAYMENT_GATEWAY,
          useValue: new FakePaymentGateway('http://localhost:3001', 'api/v1'),
        },
        { provide: PROFILE_REPOSITORY, useValue: profiles },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              ({
                'app.nodeEnv': 'production',
                'app.apiPrefix': 'api/v1',
                'app.billing.provider': 'zarinpal',
                'app.billing.apiPublicUrl': 'https://api.novis.app',
                'app.billing.appPublicUrl': 'https://novis.app',
              })[key],
            getOrThrow: (key: string) => {
              const value = {
                'app.nodeEnv': 'production',
                'app.apiPrefix': 'api/v1',
                'app.billing.provider': 'zarinpal',
                'app.billing.apiPublicUrl': 'https://api.novis.app',
                'app.billing.appPublicUrl': 'https://novis.app',
              }[key];
              if (value == null) throw new Error(`missing ${key}`);
              return value;
            },
          },
        },
        GetMyProfileUseCase,
        UpdateMyProfileUseCase,
        GetMyChildrenUseCase,
        GetStudentSnapshotUseCase,
        ListCohortStudentIdsUseCase,
        RequireLinkedChildUseCase,
        GetStudyTargetUseCase,
        UpdateStudyTargetUseCase,
        GetUserContactUseCase,
        ProfileFacade,
        ListPlansUseCase,
        StartCheckoutUseCase,
        GetEntitlementUseCase,
        GetSubscriptionUseCase,
        GetQuotaEntitlementUseCase,
        GetLatestReceiptUseCase,
        CompletePaymentUseCase,
        CompleteSandboxPaymentUseCase,
        SendExpiryRemindersUseCase,
        RequestRefundUseCase,
        ListMyRefundRequestsUseCase,
        ListRefundRequestsForAdminUseCase,
        ApproveRefundUseCase,
        RejectRefundUseCase,
        BillingFacade,
        { provide: MAILER, useClass: InMemoryMailer },
      ],
    })
      .overrideGuard(AuthGuard)
      .useClass(TestAuthGuard)
      .compile();

    app = productionModule.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const response = await app.inject({
      method: 'POST',
      url: '/billing/sandbox/complete',
      headers: { authorization: STUDENT_HEADER },
      payload: { paymentId: '11111111-1111-1111-1111-111111111111' },
    });
    expect(response.statusCode).toBe(404);
  });

  it('runs the refund flow over HTTP: request, admin approve, quota revoked', async () => {
    const ADMIN_HEADER =
      'Bearer 99999999-9999-9999-9999-999999999999:platform_admin';
    const checkout = await app.inject({
      method: 'POST',
      url: '/billing/checkout',
      headers: { authorization: STUDENT_HEADER },
      payload: { planCode: 'student_monthly', acceptedTerms: true },
    });
    const { paymentId } = JSON.parse(checkout.payload) as { paymentId: string };
    await app.inject({
      method: 'POST',
      url: '/billing/sandbox/complete',
      headers: { authorization: STUDENT_HEADER },
      payload: { paymentId },
    });

    // Non-payer cannot request a refund for this payment.
    const forbidden = await app.inject({
      method: 'POST',
      url: '/billing/refunds',
      headers: {
        authorization: 'Bearer 44444444-4444-4444-4444-444444444444:student',
      },
      payload: { paymentId },
    });
    expect(forbidden.statusCode).toBe(403);

    const requested = await app.inject({
      method: 'POST',
      url: '/billing/refunds',
      headers: { authorization: STUDENT_HEADER },
      payload: { paymentId, reason: 'test' },
    });
    expect(requested.statusCode).toBe(201);
    const refundBody = JSON.parse(requested.payload) as {
      id: string;
      status: string;
      amountToman: number;
    };
    expect(refundBody).toMatchObject({
      status: 'pending_review',
      amountToman: 700_000,
    });

    // Student is not allowed to review (support = platform_admin).
    const notAdmin = await app.inject({
      method: 'GET',
      url: '/billing/admin/refunds',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(notAdmin.statusCode).toBe(403);

    const approved = await app.inject({
      method: 'POST',
      url: `/billing/admin/refunds/${refundBody.id}/approve`,
      headers: { authorization: ADMIN_HEADER },
    });
    expect(approved.statusCode).toBe(201);
    expect(JSON.parse(approved.payload)).toMatchObject({
      status: 'refunded',
    });
    expect(
      (JSON.parse(approved.payload) as { gatewayRefundRef: string | null })
        .gatewayRefundRef,
    ).toBeTruthy();

    const mine = await app.inject({
      method: 'GET',
      url: '/billing/refunds',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(mine.statusCode).toBe(200);
    expect(JSON.parse(mine.payload)).toEqual([
      expect.objectContaining({ id: refundBody.id, status: 'refunded' }),
    ]);

    // Canceled subscription no longer grants the paid quota.
    const subscription = await app.inject({
      method: 'GET',
      url: '/billing/subscription',
      headers: { authorization: STUDENT_HEADER },
    });
    expect(JSON.parse(subscription.payload)).toMatchObject({
      status: 'expired',
      dailyQuestionLimit: 10,
    });
  });

  it('rejects parent checkout without a linked child', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/billing/checkout',
      headers: { authorization: PARENT_HEADER },
      payload: {
        planCode: 'student_monthly',
        acceptedTerms: true,
        studentId: '11111111-1111-1111-1111-111111111111',
      },
    });
    expect(response.statusCode).toBe(404);
    expect(JSON.parse(response.payload)).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('rejects checkout without accepted terms', async () => {
    const missing = await app.inject({
      method: 'POST',
      url: '/billing/checkout',
      headers: { authorization: STUDENT_HEADER },
      payload: { planCode: 'student_monthly' },
    });
    expect(missing.statusCode).toBe(400);

    const refused = await app.inject({
      method: 'POST',
      url: '/billing/checkout',
      headers: { authorization: STUDENT_HEADER },
      payload: { planCode: 'student_monthly', acceptedTerms: false },
    });
    expect(refused.statusCode).toBe(403);
    expect(JSON.parse(refused.payload)).toMatchObject({
      code: 'TERMS_NOT_ACCEPTED',
    });
  });
});
