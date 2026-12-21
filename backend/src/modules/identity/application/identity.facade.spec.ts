import { Logger } from '@nestjs/common';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import { IdentityFacade } from './identity.facade';
import { IdentityDomainError } from '../domain/identity.errors';
import type { PrismaService } from '../../../prisma/prisma.service';
import type { ProfileFacade } from '../../profile/application/profile.facade';
import type { TokenService } from '../infrastructure/token.service';
import type { EmailTokenService } from '../infrastructure/email-token.service';
import type { MailMessage } from '../../mail/domain/mailer';
import type { ConfigService } from '@nestjs/config';
import type { UserProfileView } from '../../profile/domain/profile.types';

const USER_ID = '11111111-1111-1111-1111-111111111111';

const profile: UserProfileView = {
  id: USER_ID,
  email: 'student@novis.app',
  phone: null,
  fullName: 'Test Student',
  role: 'student',
  locale: 'fa',
  status: 'active',
  emailVerifiedAt: null,
  notifications: { email: true, sms: true, push: true },
  createdAt: new Date('2026-08-16T00:00:00.000Z'),
  updatedAt: new Date('2026-08-16T00:00:00.000Z'),
  student: {
    grade: 9,
    track: null,
    subjects: [],
    inviteCode: 'NOVIS-TEST',
    schoolName: null,
    birthYear: null,
    completed: true,
  },
  parent: null,
};

function setup(status: 'active' | 'suspended' | 'inactive' | null) {
  const prisma = {
    user: {
      findUnique: jest.fn().mockResolvedValue(
        status
          ? {
              id: USER_ID,
              role: 'student',
              email: 'student@novis.app',
              status,
              fullName: 'Test Student',
              emailVerifiedAt: new Date('2026-08-01T00:00:00.000Z'),
            }
          : null,
      ),
      create: jest.fn(),
      update: jest.fn(
        (args: { where: { id: string }; data: Record<string, unknown> }) =>
          Promise.resolve({ id: args.where.id }),
      ),
    },
  };

  const tokens = {
    verifyRefreshToken: jest.fn().mockResolvedValue({
      sub: USER_ID,
      jti: 'jti-1',
      fam: 'fam-1',
      typ: 'refresh',
    }),
    revokeFamily: jest.fn().mockResolvedValue(undefined),
    rotateRefreshToken: jest.fn().mockResolvedValue({
      accessToken: 'access',
      refreshToken: 'refresh',
      expiresAt: Date.now() + 60_000,
    }),
    issueTokens: jest.fn().mockResolvedValue({
      accessToken: 'access',
      refreshToken: 'refresh',
      expiresAt: Date.now() + 60_000,
    }),
    revokeAllForUser: jest.fn().mockResolvedValue(undefined),
  };

  const profiles = {
    getProfile: jest.fn().mockResolvedValue(profile),
  };

  const sendMail = jest.fn((message: MailMessage) => {
    void message;
    return Promise.resolve();
  });
  const mailer = { send: sendMail };

  const issueToken = jest.fn().mockResolvedValue({
    token: 'plain-token-value-32bytes-long-aa',
    expiresAt: new Date(Date.now() + 60_000),
  });
  const consumeToken = jest.fn();
  const emailTokens = {
    issue: issueToken,
    consume: consumeToken,
  };

  const config = {
    get: jest.fn((key: string) =>
      key === 'app.billing.appPublicUrl' ? 'http://localhost:3000' : undefined,
    ),
  };

  const facade = new IdentityFacade(
    prisma as unknown as PrismaService,
    tokens as unknown as TokenService,
    profiles as unknown as ProfileFacade,
    mailer,
    emailTokens as unknown as EmailTokenService,
    config as unknown as ConfigService,
  );

  return {
    facade,
    tokens,
    profiles,
    prisma,
    sendMail,
    issueToken,
    consumeToken,
  };
}

describe('IdentityFacade.refresh', () => {
  it('revokes the family and does not issue tokens when the user is inactive', async () => {
    const { facade, tokens, profiles } = setup('suspended');

    await expect(facade.refresh('refresh-jwt')).rejects.toBeInstanceOf(
      IdentityDomainError,
    );

    expect(tokens.revokeFamily).toHaveBeenCalledWith('fam-1');
    expect(tokens.rotateRefreshToken).not.toHaveBeenCalled();
    expect(profiles.getProfile).not.toHaveBeenCalled();
  });

  it('revokes the family when the user no longer exists', async () => {
    const { facade, tokens } = setup(null);

    await expect(facade.refresh('refresh-jwt')).rejects.toBeInstanceOf(
      IdentityDomainError,
    );
    expect(tokens.revokeFamily).toHaveBeenCalledWith('fam-1');
    expect(tokens.rotateRefreshToken).not.toHaveBeenCalled();
  });

  it('rotates only after confirming the user is active', async () => {
    const { facade, tokens, profiles } = setup('active');

    const result = await facade.refresh('refresh-jwt');

    expect(tokens.rotateRefreshToken).toHaveBeenCalledWith(
      'refresh-jwt',
      expect.objectContaining({
        id: USER_ID,
        role: 'student',
        email: 'student@novis.app',
        status: 'active',
      }),
    );
    expect(profiles.getProfile).toHaveBeenCalled();
    expect(result.accessToken).toBe('access');
    expect(result.user.id).toBe(USER_ID);
  });
});

function uniqueEmailError() {
  return new PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
    meta: { target: 'users_email_key' },
  });
}

describe('IdentityFacade.register', () => {
  it('sends a verification mail and does not fail if sending throws', async () => {
    const { facade, prisma, sendMail, issueToken } = setup(null);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: USER_ID,
      role: 'student',
      email: 'new@novis.app',
      fullName: 'New Student',
    });
    sendMail.mockRejectedValue(new Error('smtp down'));

    const result = await facade.register({
      email: 'new@novis.app',
      password: 'password1',
      fullName: 'New Student',
      role: 'student',
      acceptedTerms: true,
      parentalConsent: true,
    });

    expect(result.accessToken).toBe('access');
    expect(issueToken).toHaveBeenCalledWith(
      USER_ID,
      'email_verify',
      expect.any(Number),
    );
    expect(sendMail).toHaveBeenCalledTimes(1);
    const verifyMail = sendMail.mock.calls[0]?.[0];
    expect(verifyMail?.to).toBe('new@novis.app');
    expect(verifyMail?.text).toContain('/verify-email?token=');
  });

  it('refuses a student register without parental consent and does not create a user', async () => {
    const { facade, prisma } = setup(null);
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      facade.register({
        email: 'new@novis.app',
        password: 'password1',
        fullName: 'New Student',
        role: 'student',
        acceptedTerms: true,
      }),
    ).rejects.toMatchObject({ code: 'PARENTAL_CONSENT_REQUIRED' });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('refuses register without accepted terms', async () => {
    const { facade, prisma } = setup(null);
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      facade.register({
        email: 'parent@novis.app',
        password: 'password1',
        fullName: 'Parent User',
        role: 'parent',
        acceptedTerms: false,
      }),
    ).rejects.toMatchObject({ code: 'TERMS_NOT_ACCEPTED' });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('stores terms and parental consent timestamps for a student', async () => {
    const { facade, prisma } = setup(null);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: USER_ID,
      role: 'student',
      email: 'new@novis.app',
      fullName: 'New Student',
    });

    await facade.register({
      email: 'new@novis.app',
      password: 'password1',
      fullName: 'New Student',
      role: 'student',
      acceptedTerms: true,
      parentalConsent: true,
    });

    const createMock = prisma.user.create as unknown as {
      mock: { calls: Array<[{ data: Record<string, unknown> }]> };
    };
    const data = createMock.mock.calls[0][0].data;
    expect(data.termsAcceptedAt).toBeInstanceOf(Date);
    expect(data.parentalConsentAt).toBeInstanceOf(Date);
  });

  it('maps a duplicate email raised by the insert to EMAIL_TAKEN (#241)', async () => {
    const { facade, prisma, sendMail, issueToken } = setup(null);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockRejectedValue(uniqueEmailError());

    await expect(
      facade.register({
        email: 'new@novis.app',
        password: 'password1',
        fullName: 'New Student',
        role: 'student',
        acceptedTerms: true,
        parentalConsent: true,
      }),
    ).rejects.toMatchObject({
      code: 'EMAIL_TAKEN',
      message: 'Email is already registered',
    });
    expect(sendMail).not.toHaveBeenCalled();
    expect(issueToken).not.toHaveBeenCalled();
  });

  it('keeps the sequential duplicate email path unchanged', async () => {
    const { facade, prisma } = setup(null);
    prisma.user.findUnique.mockResolvedValue({
      id: USER_ID,
      role: 'student',
      email: 'student@novis.app',
      status: 'active',
      fullName: 'Test Student',
      emailVerifiedAt: null,
    });

    await expect(
      facade.register({
        email: 'student@novis.app',
        password: 'password1',
        fullName: 'Test Student',
        role: 'student',
        acceptedTerms: true,
        parentalConsent: true,
      }),
    ).rejects.toMatchObject({
      code: 'EMAIL_TAKEN',
      message: 'Email is already registered',
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('rethrows a unique violation that is not on the email constraint', async () => {
    const { facade, prisma } = setup(null);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockRejectedValue(
      new PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['phone'] },
      }),
    );

    await expect(
      facade.register({
        email: 'new@novis.app',
        password: 'password1',
        fullName: 'New Student',
        role: 'student',
        acceptedTerms: true,
        parentalConsent: true,
      }),
    ).rejects.toBeInstanceOf(PrismaClientKnownRequestError);
  });
});

describe('IdentityFacade.resendVerification', () => {
  it('does nothing when the account is already verified', async () => {
    const { facade, issueToken, sendMail } = setup('active');

    await expect(
      facade.resendVerification({
        id: USER_ID,
        role: 'student',
        email: 'student@novis.app',
        status: 'active',
      }),
    ).resolves.toEqual({ ok: true });
    expect(issueToken).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });
});

describe('IdentityFacade.requestPasswordReset', () => {
  it('returns ok and does not reveal a missing account', async () => {
    const { facade, prisma, sendMail, issueToken } = setup(null);

    await expect(
      facade.requestPasswordReset('missing@novis.app'),
    ).resolves.toEqual({ ok: true });
    expect(prisma.user.findUnique).toHaveBeenCalled();
    expect(issueToken).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('sends a reset mail only for a verified account', async () => {
    const { facade, sendMail, issueToken } = setup('active');

    await expect(
      facade.requestPasswordReset('student@novis.app'),
    ).resolves.toEqual({ ok: true });
    expect(issueToken).toHaveBeenCalledWith(
      USER_ID,
      'password_reset',
      expect.any(Number),
    );
    expect(sendMail).toHaveBeenCalledTimes(1);
    const resetMail = sendMail.mock.calls[0]?.[0];
    expect(resetMail?.to).toBe('student@novis.app');
    expect(resetMail?.subject).toContain('Novis');
    expect(resetMail?.text).toContain('/reset-password?token=');
    expect(resetMail?.text).not.toContain('accessToken');
    expect(resetMail?.text).not.toMatch(/eyJ/);
  });

  it('does not send a reset mail for an unverified account', async () => {
    const { facade, prisma, sendMail, issueToken } = setup('active');
    prisma.user.findUnique.mockResolvedValue({
      id: USER_ID,
      email: 'student@novis.app',
      fullName: 'Test Student',
      emailVerifiedAt: null,
    });

    await expect(
      facade.requestPasswordReset('student@novis.app'),
    ).resolves.toEqual({ ok: true });
    expect(issueToken).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });
});

describe('IdentityFacade.confirmPasswordReset', () => {
  it('rejects an invalid token', async () => {
    const { facade, consumeToken, tokens } = setup('active');
    consumeToken.mockResolvedValue(null);

    await expect(
      facade.confirmPasswordReset('bad-token-value-32bytes-long', 'new-pass-9'),
    ).rejects.toMatchObject({ code: 'TOKEN_INVALID' });
    expect(tokens.revokeAllForUser).not.toHaveBeenCalled();
  });

  it('updates the password, consumes the token, and revokes sessions', async () => {
    const { facade, consumeToken, tokens, prisma } = setup('active');
    consumeToken.mockResolvedValue({ userId: USER_ID });

    await expect(
      facade.confirmPasswordReset(
        'plain-token-value-32bytes-long-aa',
        'new-pass-9',
      ),
    ).resolves.toEqual({ ok: true });

    expect(consumeToken).toHaveBeenCalledWith(
      'plain-token-value-32bytes-long-aa',
      'password_reset',
    );
    expect(prisma.user.update).toHaveBeenCalledTimes(1);
    expect(prisma.user.update.mock.calls[0][0].where.id).toBe(USER_ID);
    expect(tokens.revokeAllForUser).toHaveBeenCalledWith(USER_ID);
  });
});

describe('IdentityFacade.verifyEmail', () => {
  it('sets emailVerifiedAt when the token is valid', async () => {
    const { facade, consumeToken, prisma } = setup('active');
    consumeToken.mockResolvedValue({ userId: USER_ID });

    await expect(
      facade.verifyEmail('plain-token-value-32bytes-long-aa'),
    ).resolves.toEqual({ ok: true });
    expect(consumeToken).toHaveBeenCalledWith(
      'plain-token-value-32bytes-long-aa',
      'email_verify',
    );
    expect(prisma.user.update).toHaveBeenCalledTimes(1);
    const updateArg = prisma.user.update.mock.calls[0][0];
    expect(updateArg.where.id).toBe(USER_ID);
    expect(updateArg.data.emailVerifiedAt).toBeInstanceOf(Date);
  });
});

describe('IdentityFacade mail failures (#114)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('logs a send failure without the recipient email address', async () => {
    const errorLog = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const { facade, prisma, sendMail } = setup(null);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: USER_ID,
      role: 'student',
      email: 'new@novis.app',
      fullName: 'New Student',
    });
    sendMail.mockRejectedValue(new Error('smtp down'));

    await facade.register({
      email: 'new@novis.app',
      password: 'password1',
      fullName: 'New Student',
      role: 'student',
      acceptedTerms: true,
      parentalConsent: true,
    });

    const logged = JSON.stringify(errorLog.mock.calls);
    expect(logged).toContain('Failed to send transactional email');
    expect(logged).not.toContain('new@novis.app');
    expect(logged).toContain('smtp down');
  });

  it('redacts an email address echoed by the mail provider from the error log', async () => {
    const errorLog = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const { facade, prisma, sendMail } = setup(null);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: USER_ID,
      role: 'student',
      email: 'new@novis.app',
      fullName: 'New Student',
    });
    sendMail.mockRejectedValue(
      new Error('550 <new@novis.app> rejected by relay (code 550)'),
    );

    await facade.register({
      email: 'new@novis.app',
      password: 'password1',
      fullName: 'New Student',
      role: 'student',
      acceptedTerms: true,
      parentalConsent: true,
    });

    const logged = JSON.stringify(errorLog.mock.calls);
    expect(logged).not.toContain('new@novis.app');
    expect(logged).toContain('550');
    expect(logged).toContain('rejected by relay');
    expect(logged).toContain('Failed to send transactional email');
  });
});
