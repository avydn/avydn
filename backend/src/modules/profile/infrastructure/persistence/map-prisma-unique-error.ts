import { uniqueViolationFields } from '../../../../common/prisma/unique-violation';
import { ProfileDomainError } from '../../domain/profile.errors';

/** Maps Prisma unique-constraint failures to ProfileDomainError CONFLICT. */
export function mapPrismaUniqueConflict(error: unknown): never {
  const fields = uniqueViolationFields(error);
  if (fields) {
    const joined = fields.join(',').toLowerCase();

    if (joined.includes('phone')) {
      throw new ProfileDomainError(
        'CONFLICT',
        'Phone number is already in use',
      );
    }
    if (joined.includes('invite_code') || joined.includes('invitecode')) {
      throw new ProfileDomainError('CONFLICT', 'Invite code is already in use');
    }
    throw new ProfileDomainError('CONFLICT', 'Unique constraint violated');
  }
  throw error;
}

export async function withProfileUniqueConflict<T>(
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    mapPrismaUniqueConflict(error);
  }
}
