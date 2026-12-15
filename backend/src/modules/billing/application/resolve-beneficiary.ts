import type { AuthUser } from '../../../common/auth';
import { ProfileDomainError } from '../../profile/domain/profile.errors';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { BillingDomainError } from '../domain/billing.errors';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveBillingBeneficiary(
  profiles: ProfileFacade,
  authUser: AuthUser,
  studentId: string | undefined,
): Promise<string> {
  if (studentId && !UUID_RE.test(studentId)) {
    throw new BillingDomainError('VALIDATION', 'شناسه دانش‌آموز معتبر نیست.');
  }

  if (authUser.role === 'student') {
    if (studentId && studentId !== authUser.id) {
      throw new BillingDomainError(
        'FORBIDDEN',
        'دانش‌آموز فقط می‌تواند برای خودش اشتراک بخرد.',
      );
    }
    return authUser.id;
  }

  if (authUser.role === 'parent') {
    if (!studentId) {
      throw new BillingDomainError(
        'VALIDATION',
        'شناسه دانش‌آموز برای پرداخت ولی الزامی است.',
      );
    }
    try {
      await profiles.requireLinkedChild(authUser, studentId);
    } catch (error) {
      if (error instanceof ProfileDomainError) {
        throw new BillingDomainError(
          error.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'FORBIDDEN',
          error.message,
        );
      }
      throw error;
    }
    return studentId;
  }

  throw new BillingDomainError(
    'FORBIDDEN',
    'فقط دانش‌آموز یا ولی می‌تواند اشتراک را مدیریت کند.',
  );
}
