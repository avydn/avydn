import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import { ProfileDomainError } from '../../domain/profile.errors';

function targetFields(error: PrismaClientKnownRequestError): string[] {
  const target = error.meta?.target;
  if (Array.isArray(target)) return target.map(String);
  if (typeof target === 'string') return [target];
  return [];
}

/** Maps Prisma unique-constraint failures to ProfileDomainError CONFLICT. */
export function mapPrismaUniqueConflict(error: unknown): never {
  if (
    error instanceof PrismaClientKnownRequestError &&
    error.code === 'P2002'
  ) {
    const fields = targetFields(error);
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
