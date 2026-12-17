import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../../common/auth';
import { GetMyChildrenUseCase } from '../../profile/application/get-my-children.use-case';
import { GetMyProfileUseCase } from '../../profile/application/get-my-profile.use-case';
import { GetStudentSnapshotUseCase } from '../../profile/application/get-student-snapshot.use-case';
import { GetStudyTargetUseCase } from '../../profile/application/get-study-target.use-case';
import { GetUserContactUseCase } from '../../profile/application/get-user-contact.use-case';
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
import { FakePaymentGateway } from '../infrastructure/payment/fake.gateway';
import type { PaymentGateway } from '../infrastructure/payment/payment.gateway';
import { BillingDomainError } from '../domain/billing.errors';
import { addCalendarDays } from '../domain/subscription-period';
import { InMemoryBillingRepository } from '../testing/in-memory-billing.repository';
import type { MarkPaymentFailedResult } from '../infrastructure/persistence/billing.repository';
import { InMemoryMailer } from '../../mail/testing/in-memory.mailer';
import { BillingFacade } from './billing.facade';
import { CompletePaymentUseCase } from './complete-payment.use-case';
import { CompleteSandboxPaymentUseCase } from './complete-sandbox-payment.use-case';
import { GetEntitlementUseCase } from './get-entitlement.use-case';
import { GetLatestReceiptUseCase } from './get-latest-receipt.use-case';
import { GetQuotaEntitlementUseCase } from './get-quota-entitlement.use-case';
import { GetSubscriptionUseCase } from './get-subscription.use-case';
import { ListPlansUseCase } from './list-plans.use-case';
import { SendExpiryRemindersUseCase } from './send-expiry-reminders.use-case';
import { StartCheckoutUseCase } from './start-checkout.use-case';
import {
  ListMyRefundRequestsUseCase,
  ListRefundRequestsForAdminUseCase,
} from './list-refund-requests.use-cases';
import { RequestRefundUseCase } from './request-refund.use-case';
import {
  ApproveRefundUseCase,
  RejectRefundUseCase,
} from './review-refund.use-cases';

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

function testConfig(overrides: Record<string, unknown> = {}): ConfigService {
  const map: Record<string, unknown> = {
    'app.nodeEnv': 'test',
    'app.apiPrefix': 'api/v1',
    'app.billing.provider': 'fake',
    'app.billing.apiPublicUrl': 'http://localhost:3001',
    'app.billing.appPublicUrl': 'http://localhost:3000',
    ...overrides,
  };
  return {
    get: (key: string) => map[key],
    getOrThrow: (key: string) => {
      if (map[key] == null) throw new Error(`missing ${key}`);
      return map[key];
    },
  } as ConfigService;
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

function buildFacade(
  profiles = new InMemoryProfileRepository(),
  configOverrides: Record<string, unknown> = {},
  gateway: PaymentGateway = new FakePaymentGateway(
    'http://localhost:3001',
    'api/v1',
  ),
  repo = new InMemoryBillingRepository(),
) {
  const config = testConfig(configOverrides);
  const mailer = new InMemoryMailer();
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
  const entitlements = new GetEntitlementUseCase(repo);
  const completePayment = new CompletePaymentUseCase(
    repo,
    gateway,
    mailer,
    new GetUserContactUseCase(profiles),
  );
  const facade = new BillingFacade(
    new ListPlansUseCase(),
    new StartCheckoutUseCase(repo, gateway, profileFacade, config),
    new GetSubscriptionUseCase(profileFacade, entitlements),
    new GetQuotaEntitlementUseCase(profileFacade, entitlements),
    entitlements,
    new GetLatestReceiptUseCase(profileFacade, repo),
    completePayment,
    new CompleteSandboxPaymentUseCase(repo, completePayment, config),
    new SendExpiryRemindersUseCase(
      repo,
      mailer,
      new GetUserContactUseCase(profiles),
      config,
    ),
    new RequestRefundUseCase(repo),
    new ListMyRefundRequestsUseCase(repo),
    new ListRefundRequestsForAdminUseCase(repo),
    new ApproveRefundUseCase(repo, gateway),
    new RejectRefundUseCase(repo),
  );
  return { facade, repo, profiles, mailer };
}

/**
 * #113 race double: runs an interleaved action exactly when a failure callback
 * is about to mark the payment failed, i.e. after it already read the payment.
 */
class InterleavedFailureRepository extends InMemoryBillingRepository {
  beforeMarkFailed: (() => Promise<void>) | null = null;

  override async markPaymentFailed(
    paymentId: string,
    rawPayload: unknown,
  ): Promise<MarkPaymentFailedResult> {
    const hook = this.beforeMarkFailed;
    this.beforeMarkFailed = null;
    if (hook) await hook();
    return super.markPaymentFailed(paymentId, rawPayload);
  }
}

describe('Billing use cases', () => {
  let profiles: InMemoryProfileRepository;
  let facade: BillingFacade;
  let repo: InMemoryBillingRepository;
  let mailer: InMemoryMailer;

  beforeEach(() => {
    profiles = new InMemoryProfileRepository();
    seedFamily(profiles);
    ({ facade, repo, mailer } = buildFacade(profiles));
  });

  it('lists purchasable student plans', () => {
    expect(facade.listPlans().map((plan) => plan.code)).toEqual([
      'student_monthly',
      'student_yearly',
    ]);
  });

  it('lets a student checkout and activate a monthly plan via sandbox', async () => {
    const checkout = await facade.checkout(studentAuth(), {
      planCode: 'student_monthly',
      acceptedTerms: true,
    });
    expect(checkout.amountToman).toBe(700_000);
    expect(checkout.provider).toBe('fake');
    expect(checkout.authority.startsWith('fake:')).toBe(true);

    const paid = await facade.completeSandbox(studentAuth(), {
      paymentId: checkout.paymentId,
    });
    expect(paid.status).toBe('paid');
    expect(paid.alreadyProcessed).toBe(false);
    expect(paid.subscription?.planCode).toBe('student_monthly');
    expect(paid.subscription?.dailyQuestionLimit).toBe(50);
    expect(paid.subscription?.endsAt).toBeInstanceOf(Date);
    expect(
      paid.subscription!.endsAt!.getTime() -
        paid.subscription!.startsAt!.getTime(),
    ).toBe(30 * 24 * 60 * 60 * 1000);

    const entitlement = await facade.getSubscription(studentAuth());
    expect(entitlement.status).toBe('active');
    expect(await facade.getDailyQuestionLimit(STUDENT_ID)).toBe(50);
  });

  it('refuses sandbox complete in production', async () => {
    const { facade: productionFacade } = buildFacade(profiles, {
      'app.nodeEnv': 'production',
    });
    await expect(
      productionFacade.completeSandbox(studentAuth(), {
        paymentId: '11111111-1111-1111-1111-111111111111',
      }),
    ).rejects.toMatchObject({ code: 'SANDBOX_DISABLED' });
  });

  it('does not extend the subscription twice for the same authority', async () => {
    const checkout = await facade.checkout(studentAuth(), {
      planCode: 'student_monthly',
      acceptedTerms: true,
    });
    const first = await facade.completePayment({
      authority: checkout.authority,
      status: 'OK',
    });
    const second = await facade.completePayment({
      authority: checkout.authority,
      status: 'OK',
    });

    expect(first.alreadyProcessed).toBe(false);
    expect(second.alreadyProcessed).toBe(true);
    expect(second.outcome).toBe('already_processed');
    expect(second.subscription?.endsAt?.getTime()).toBe(
      first.subscription?.endsAt?.getTime(),
    );
    expect(mailer.sent).toHaveLength(1);
    expect(await facade.getDailyQuestionLimit(STUDENT_ID)).toBe(50);
  });

  it('marks a cancelled gateway return as failed and keeps the free quota', async () => {
    const checkout = await facade.checkout(studentAuth(), {
      planCode: 'student_monthly',
      acceptedTerms: true,
    });
    const cancelled = await facade.completePayment({
      authority: checkout.authority,
      status: 'NOK',
    });
    expect(cancelled).toMatchObject({
      status: 'failed',
      outcome: 'cancelled',
      subscription: null,
    });
    const stored = await repo.findPaymentByAuthority(checkout.authority);
    expect(stored?.status).toBe('failed');
    expect(await facade.getDailyQuestionLimit(STUDENT_ID)).toBe(10);
    expect((await facade.getSubscription(studentAuth())).status).toBe('free');
    expect(mailer.sent).toHaveLength(0);
    expect(await facade.getReceipt(studentAuth())).toBeNull();
  });

  it('marks a rejected verify as failed without creating a subscription', async () => {
    const failingGateway: PaymentGateway = {
      providerName: 'fake',
      createPayment: (input) =>
        new FakePaymentGateway('http://localhost:3001', 'api/v1').createPayment(
          input,
        ),
      verifyPayment: () => {
        throw new BillingDomainError('PAYMENT_FAILED', 'پرداخت تأیید نشد.');
      },
      refundPayment: (input) =>
        new FakePaymentGateway('http://localhost:3001', 'api/v1').refundPayment(
          input,
        ),
    };
    const { facade: failingFacade, repo: failingRepo } = buildFacade(
      profiles,
      {},
      failingGateway,
    );
    const checkout = await failingFacade.checkout(studentAuth(), {
      planCode: 'student_monthly',
      acceptedTerms: true,
    });
    const failed = await failingFacade.completePayment({
      authority: checkout.authority,
      status: 'OK',
    });
    expect(failed.outcome).toBe('gateway_failed');
    expect(failed.subscription).toBeNull();
    expect(failed.receipt).toBeNull();
    expect(
      (await failingRepo.findPaymentByAuthority(checkout.authority))?.status,
    ).toBe('failed');
    expect(await failingFacade.getDailyQuestionLimit(STUDENT_ID)).toBe(10);
  });

  it('returns missing_authority without touching subscriptions', async () => {
    const result = await facade.completePayment({ authority: '   ' });
    expect(result.outcome).toBe('missing_authority');
    expect(result.status).toBe('failed');
    expect(await facade.getDailyQuestionLimit(STUDENT_ID)).toBe(10);
  });

  it('lets a parent checkout for a linked child', async () => {
    await profiles.saveParentProfile({
      userId: PARENT_ID,
      fullName: 'سارا',
      phone: null,
      childStudentId: STUDENT_ID,
    });
    // #23: seeded links start pending; this test needs an approved link.
    const [link] = await profiles.listChildren(PARENT_ID);
    await profiles.approveParentLink(link.linkId, STUDENT_ID);

    const checkout = await facade.checkout(parentAuth(), {
      planCode: 'student_yearly',
      studentId: STUDENT_ID,
      acceptedTerms: true,
    });
    await facade.completeSandbox(parentAuth(), {
      paymentId: checkout.paymentId,
    });

    const child = await facade.getSubscription(parentAuth(), STUDENT_ID);
    expect(child.status).toBe('active');
    expect(child.planCode).toBe('student_yearly');
    expect(await facade.getDailyQuestionLimit(STUDENT_ID)).toBe(50);
    expect(await facade.getDailyQuestionLimit(PARENT_ID)).toBe(10);
  });

  it('issues an in-app and email receipt only after a successful settle', async () => {
    const checkout = await facade.checkout(studentAuth(), {
      planCode: 'student_monthly',
      acceptedTerms: true,
    });
    const paid = await facade.completePayment({
      authority: checkout.authority,
      status: 'OK',
    });
    const stored = await repo.findPaymentByAuthority(checkout.authority);
    expect(paid.receipt).toMatchObject({
      paymentId: checkout.paymentId,
      planCode: 'student_monthly',
      planNameFa: 'پلن دانش‌آموز ماهانه',
      amountToman: 700_000,
      authority: checkout.authority,
      refId: stored?.refId,
    });
    expect(await facade.getReceipt(studentAuth())).toEqual(paid.receipt);
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]?.to).toBe('student@novis.app');
    expect(mailer.sent[0]?.text).toContain('۷۰۰٬۰۰۰ تومان');
    expect(mailer.sent[0]?.text).toContain('پلن دانش‌آموز ماهانه');
    expect(mailer.sent[0]?.text).toContain(checkout.authority);
    expect(mailer.sent[0]?.text).toContain(stored?.refId ?? 'missing-ref');
  });

  it('rejects a parent checkout for an unlinked child', async () => {
    await expect(
      facade.checkout(parentAuth(), {
        planCode: 'student_monthly',
        studentId: STUDENT_ID,
        acceptedTerms: true,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('rejects a student buying for someone else', async () => {
    await expect(
      facade.checkout(studentAuth(), {
        planCode: 'student_monthly',
        studentId: OTHER_ID,
        acceptedTerms: true,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('returns the free entitlement before any payment', async () => {
    const entitlement = await facade.getSubscription(studentAuth());
    expect(entitlement).toMatchObject({
      planCode: 'free',
      status: 'free',
      dailyQuestionLimit: 10,
    });
    const quota = await facade.getQuota(studentAuth());
    expect(quota.dailyQuestionLimit).toBe(10);
    expect(quota.planCode).toBe('free');
  });

  it('blocks checkout until the payer email is verified', async () => {
    profiles.seed(
      makeStudentUser({
        status: 'active',
        emailVerifiedAt: null,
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

    await expect(
      facade.checkout(studentAuth(), {
        planCode: 'student_monthly',
        acceptedTerms: true,
      }),
    ).rejects.toMatchObject({ code: 'EMAIL_NOT_VERIFIED' });
  });

  it('blocks checkout until terms are accepted', async () => {
    await expect(
      facade.checkout(studentAuth(), {
        planCode: 'student_monthly',
        acceptedTerms: false,
      }),
    ).rejects.toMatchObject({ code: 'TERMS_NOT_ACCEPTED' });
  });

  it('drops to the free quota after endsAt and extends a live period from the current end', async () => {
    const firstCheckout = await facade.checkout(studentAuth(), {
      planCode: 'student_monthly',
      acceptedTerms: true,
    });
    const first = await facade.completePayment({
      authority: firstCheckout.authority,
      status: 'OK',
    });
    const firstEnd = first.subscription!.endsAt!;

    const secondCheckout = await facade.checkout(studentAuth(), {
      planCode: 'student_monthly',
      acceptedTerms: true,
    });
    const second = await facade.completePayment({
      authority: secondCheckout.authority,
      status: 'OK',
    });
    expect(second.subscription!.endsAt!.getTime()).toBe(
      addCalendarDays(firstEnd, 30).getTime(),
    );

    const stored = [...repo.subscriptions.values()][0];
    stored.endsAt = new Date('2020-01-01T00:00:00.000Z');
    expect(await facade.getDailyQuestionLimit(STUDENT_ID)).toBe(10);
    expect((await facade.getSubscription(studentAuth())).status).toBe(
      'expired',
    );
    expect((await facade.getSubscription(studentAuth())).expiringSoon).toBe(
      false,
    );
  });

  it('sends one expiry reminder a few days before endsAt', async () => {
    const checkout = await facade.checkout(studentAuth(), {
      planCode: 'student_monthly',
      acceptedTerms: true,
    });
    await facade.completePayment({
      authority: checkout.authority,
      status: 'OK',
    });
    const stored = [...repo.subscriptions.values()][0];
    const now = new Date('2026-08-26T09:00:00.000Z');
    stored.endsAt = addCalendarDays(now, 2);
    mailer.clear();

    const first = await facade.sendExpiryReminders(now);
    expect(first.sent).toBe(1);
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]?.to).toBe('student@novis.app');
    expect(mailer.sent[0]?.subject).toContain('انقضا');
    expect(mailer.sent[0]?.text).toContain('/billing');
    expect(mailer.sent[0]?.text).toContain('۱۰ سوال');

    const second = await facade.sendExpiryReminders(now);
    expect(second.sent).toBe(0);
    expect(mailer.sent).toHaveLength(1);

    stored.endsAt = addCalendarDays(now, 10);
    stored.reminderSentForEndsAt = null;
    const tooEarly = await facade.sendExpiryReminders(now);
    expect(tooEarly.sent).toBe(0);
  });

  describe('payment failure vs completion race (#113)', () => {
    it('keeps a concurrently paid payment when a late failure callback arrives', async () => {
      const racingRepo = new InterleavedFailureRepository();
      const { facade: racingFacade } = buildFacade(
        profiles,
        {},
        undefined,
        racingRepo,
      );
      const checkout = await racingFacade.checkout(studentAuth(), {
        planCode: 'student_monthly',
        acceptedTerms: true,
      });

      // The failure callback already read the payment as pending; the
      // successful callback completes it before the failure write lands.
      racingRepo.beforeMarkFailed = async () => {
        const paid = await racingFacade.completePayment({
          authority: checkout.authority,
          status: 'OK',
        });
        expect(paid.status).toBe('paid');
      };

      const late = await racingFacade.completePayment({
        authority: checkout.authority,
        status: 'NOK',
      });

      expect(late).toMatchObject({
        status: 'failed',
        outcome: 'cancelled',
        alreadyProcessed: true,
      });
      expect(
        (await racingRepo.findPaymentByAuthority(checkout.authority))?.status,
      ).toBe('paid');
      expect(
        await racingRepo.findLiveSubscription(STUDENT_ID, new Date()),
      ).not.toBeNull();
      expect(await racingFacade.getDailyQuestionLimit(STUDENT_ID)).toBe(50);
    });

    it('does not downgrade a paid payment when a failure callback arrives later', async () => {
      const checkout = await facade.checkout(studentAuth(), {
        planCode: 'student_monthly',
        acceptedTerms: true,
      });
      await facade.completePayment({
        authority: checkout.authority,
        status: 'OK',
      });

      const late = await facade.completePayment({
        authority: checkout.authority,
        status: 'NOK',
      });

      expect(late).toMatchObject({
        status: 'failed',
        outcome: 'cancelled',
        alreadyProcessed: true,
      });
      expect(
        (await repo.findPaymentByAuthority(checkout.authority))?.status,
      ).toBe('paid');
      expect(await facade.getDailyQuestionLimit(STUDENT_ID)).toBe(50);
    });

    it('treats a repeated failure callback as already processed without error', async () => {
      const checkout = await facade.checkout(studentAuth(), {
        planCode: 'student_monthly',
        acceptedTerms: true,
      });
      const first = await facade.completePayment({
        authority: checkout.authority,
        status: 'NOK',
      });
      const second = await facade.completePayment({
        authority: checkout.authority,
        status: 'NOK',
      });

      expect(first.alreadyProcessed).toBe(false);
      expect(second).toMatchObject({
        status: 'failed',
        outcome: 'cancelled',
        alreadyProcessed: true,
      });
      expect(
        (await repo.findPaymentByAuthority(checkout.authority))?.status,
      ).toBe('failed');
    });

    it('returns the successful result when verify rejects after the payment was completed', async () => {
      const racingRepo = new InterleavedFailureRepository();
      const fake = new FakePaymentGateway('http://localhost:3001', 'api/v1');
      const failingGateway: PaymentGateway = {
        providerName: 'fake',
        createPayment: (input) => fake.createPayment(input),
        verifyPayment: () => {
          throw new BillingDomainError('PAYMENT_FAILED', 'پرداخت تأیید نشد.');
        },
        refundPayment: (input) => fake.refundPayment(input),
      };
      const { facade: racingFacade } = buildFacade(
        profiles,
        {},
        failingGateway,
        racingRepo,
      );
      const checkout = await racingFacade.checkout(studentAuth(), {
        planCode: 'student_monthly',
        acceptedTerms: true,
      });

      // A concurrent webhook completes the payment while verify is rejecting.
      racingRepo.beforeMarkFailed = async () => {
        await racingRepo.completePaidPayment({
          paymentId: checkout.paymentId,
          refId: 'REF-RACE',
          rawPayload: { race: true },
          now: new Date(),
          periodDays: 30,
          planCode: 'student_monthly',
          provider: 'fake',
        });
      };

      const result = await racingFacade.completePayment({
        authority: checkout.authority,
        status: 'OK',
      });

      expect(result).toMatchObject({
        status: 'paid',
        outcome: 'already_processed',
        alreadyProcessed: true,
      });
      expect(result.receipt?.refId).toBe('REF-RACE');
      expect(
        (await racingRepo.findPaymentByAuthority(checkout.authority))?.status,
      ).toBe('paid');
      expect(await racingFacade.getDailyQuestionLimit(STUDENT_ID)).toBe(50);
    });
  });
});
