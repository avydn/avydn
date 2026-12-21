import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../../common/auth';
import { isUniqueViolationOn } from '../../../common/prisma/unique-violation';
import { PrismaService } from '../../../prisma/prisma.service';
import { MAILER, type Mailer } from '../../mail/domain/mailer';
import {
  buildPasswordResetEmail,
  buildVerifyEmail,
} from '../../mail/domain/templates';
import { ProfileFacade } from '../../profile/application/profile.facade';
import type { UserProfileView } from '../../profile/domain/profile.types';
import {
  EMAIL_VERIFY_TTL_MS,
  PASSWORD_RESET_TTL_MS,
  joinAppUrl,
} from '../domain/email-token';
import { IdentityDomainError } from '../domain/identity.errors';
import { assertRegisterLegalConsent } from '../domain/legal-consent';
import { hashPassword, verifyPassword } from '../domain/password';
import { EmailTokenService } from '../infrastructure/email-token.service';
import type { IssuedTokens } from '../infrastructure/token.service';
import { TokenService } from '../infrastructure/token.service';

export type AuthResult = IssuedTokens & {
  user: UserProfileView;
};

export type RegisterCommand = {
  email: string;
  password: string;
  fullName: string;
  role: 'student' | 'parent' | 'teacher' | 'school_admin';
  acceptedTerms: boolean;
  parentalConsent?: boolean;
};

export type LoginCommand = {
  email: string;
  password: string;
};

@Injectable()
export class IdentityFacade {
  private readonly logger = new Logger(IdentityFacade.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly profiles: ProfileFacade,
    @Inject(MAILER) private readonly mailer: Mailer,
    private readonly emailTokens: EmailTokenService,
    private readonly config: ConfigService,
  ) {}

  async register(command: RegisterCommand): Promise<AuthResult> {
    const email = normalizeEmail(command.email);
    assertEmail(email);

    const fullName = command.fullName.trim();
    if (fullName.length < 2) {
      throw new IdentityDomainError('VALIDATION', 'Full name is required');
    }

    const allowedRoles = new Set([
      'student',
      'parent',
      'teacher',
      'school_admin',
    ]);
    if (!allowedRoles.has(command.role)) {
      throw new IdentityDomainError('VALIDATION', 'Invalid role');
    }

    assertRegisterLegalConsent({
      role: command.role,
      acceptedTerms: command.acceptedTerms,
      parentalConsent: command.parentalConsent,
    });

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new IdentityDomainError(
        'EMAIL_TAKEN',
        'Email is already registered',
      );
    }

    const passwordHash = await hashPassword(command.password);

    let user: {
      id: string;
      role: string;
      email: string | null;
      fullName: string | null;
    };
    try {
      user = await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          fullName,
          role: command.role,
          status: 'active',
          termsAcceptedAt: new Date(),
          parentalConsentAt:
            command.role === 'student' ? new Date() : undefined,
          student:
            command.role === 'student'
              ? { create: { subjects: [] } }
              : undefined,
          parent: command.role === 'parent' ? { create: {} } : undefined,
        },
        select: { id: true, role: true, email: true, fullName: true },
      });
    } catch (error) {
      // A concurrent registration can pass the check above and lose the
      // insert race on users_email_key. Surface it exactly like the
      // sequential duplicate-email path instead of a raw Prisma error.
      if (isUniqueViolationOn(error, 'email')) {
        throw new IdentityDomainError(
          'EMAIL_TAKEN',
          'Email is already registered',
        );
      }
      throw error;
    }

    await this.dispatchVerificationEmail(user);
    return this.issueForUser(user);
  }

  async login(command: LoginCommand): Promise<AuthResult> {
    const email = normalizeEmail(command.email);
    assertEmail(email);

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        role: true,
        email: true,
        passwordHash: true,
        status: true,
      },
    });

    const valid =
      user && (await verifyPassword(command.password, user.passwordHash));
    if (!user || !valid) {
      throw new IdentityDomainError(
        'INVALID_CREDENTIALS',
        'Invalid email or password',
      );
    }

    if (user.status === 'suspended' || user.status === 'inactive') {
      throw new IdentityDomainError(
        'INACTIVE_ACCOUNT',
        'This account is not active',
      );
    }

    return this.issueForUser(user);
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    const payload = await this.tokens.verifyRefreshToken(refreshToken);
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, email: true, status: true },
    });

    if (!user || user.status === 'suspended' || user.status === 'inactive') {
      await this.tokens.revokeFamily(payload.fam);
      throw new IdentityDomainError(
        'UNAUTHORIZED',
        'Invalid or inactive session',
      );
    }

    const tokens = await this.tokens.rotateRefreshToken(refreshToken, user);
    const profile = await this.profiles.getProfile({
      id: user.id,
      role: user.role,
      email: user.email,
      status: 'active',
    });
    return { ...tokens, user: profile };
  }

  async logout(refreshToken?: string): Promise<{ ok: true }> {
    if (refreshToken) await this.tokens.revokeRefreshToken(refreshToken);
    return { ok: true };
  }

  async requestPasswordReset(email: string): Promise<{ ok: true }> {
    const normalized = normalizeEmail(email);
    assertEmail(normalized);

    const user = await this.prisma.user.findUnique({
      where: { email: normalized },
      select: {
        id: true,
        email: true,
        fullName: true,
        emailVerifiedAt: true,
      },
    });

    if (user?.email && user.emailVerifiedAt) {
      const issued = await this.emailTokens.issue(
        user.id,
        'password_reset',
        PASSWORD_RESET_TTL_MS,
      );
      const message = buildPasswordResetEmail({
        fullName: user.fullName,
        link: this.appLink('/reset-password', issued.token),
        expiresLabel: '۶۰ دقیقه',
      });
      await this.safeSend({ to: user.email, ...message });
    }

    return { ok: true };
  }

  async confirmPasswordReset(
    token: string,
    password: string,
  ): Promise<{ ok: true }> {
    const consumed = await this.emailTokens.consume(token, 'password_reset');
    if (!consumed) {
      throw new IdentityDomainError(
        'TOKEN_INVALID',
        'This reset link is invalid or has expired',
      );
    }

    const passwordHash = await hashPassword(password);
    await this.prisma.user.update({
      where: { id: consumed.userId },
      data: { passwordHash },
    });
    await this.tokens.revokeAllForUser(consumed.userId);
    return { ok: true };
  }

  async verifyEmail(token: string): Promise<{ ok: true }> {
    const consumed = await this.emailTokens.consume(token, 'email_verify');
    if (!consumed) {
      throw new IdentityDomainError(
        'TOKEN_INVALID',
        'This verification link is invalid or has expired',
      );
    }

    await this.prisma.user.update({
      where: { id: consumed.userId },
      data: { emailVerifiedAt: new Date() },
    });
    return { ok: true };
  }

  async resendVerification(authUser: AuthUser): Promise<{ ok: true }> {
    const user = await this.prisma.user.findUnique({
      where: { id: authUser.id },
      select: {
        id: true,
        email: true,
        fullName: true,
        emailVerifiedAt: true,
      },
    });
    if (!user?.email) {
      throw new IdentityDomainError('VALIDATION', 'No email on this account');
    }
    if (user.emailVerifiedAt) {
      return { ok: true };
    }
    await this.dispatchVerificationEmail(user);
    return { ok: true };
  }

  async getProfileForAuthUser(authUser: AuthUser): Promise<UserProfileView> {
    return this.profiles.getProfile(authUser);
  }

  private async dispatchVerificationEmail(user: {
    id: string;
    email: string | null;
    fullName?: string | null;
  }): Promise<void> {
    if (!user.email) return;
    const issued = await this.emailTokens.issue(
      user.id,
      'email_verify',
      EMAIL_VERIFY_TTL_MS,
    );
    const message = buildVerifyEmail({
      fullName: user.fullName ?? null,
      link: this.appLink('/verify-email', issued.token),
      expiresLabel: '۲۴ ساعت',
    });
    await this.safeSend({ to: user.email, ...message });
  }

  private appLink(path: string, token: string): string {
    const base =
      this.config.get<string>('app.billing.appPublicUrl') ??
      'http://localhost:3000';
    return joinAppUrl(base, path, token);
  }

  private async safeSend(message: {
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<void> {
    try {
      await this.mailer.send(message);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Failed to send transactional email: ${redactEmailAddresses(detail)}`,
      );
    }
  }

  private async issueForUser(user: {
    id: string;
    role: string;
    email: string | null;
  }): Promise<AuthResult> {
    const tokens = await this.tokens.issueTokens(user);
    const profile = await this.profiles.getProfile({
      id: user.id,
      role: user.role as AuthUser['role'],
      email: user.email,
      status: 'active',
    });
    return { ...tokens, user: profile };
  }
}

/**
 * SMTP/provider errors can echo the recipient back (`550 <user@x> rejected`).
 * Mask anything address-shaped; keep the provider code and text for debugging.
 */
function redactEmailAddresses(text: string): string {
  return text.replace(
    /[^\s<>()[\]@,;:"]+@[^\s<>()[\]@,;:"]+/g,
    '[email redacted]',
  );
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function assertEmail(email: string): void {
  if (!email.includes('@') || email.length < 5) {
    throw new IdentityDomainError('VALIDATION', 'Enter a valid email');
  }
}
