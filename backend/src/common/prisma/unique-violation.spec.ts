import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import { isUniqueViolationOn, uniqueViolationFields } from './unique-violation';

function uniqueError(target?: string | string[]) {
  return new PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
    meta: target === undefined ? undefined : { target },
  });
}

describe('uniqueViolationFields', () => {
  it('returns null for errors that are not a Prisma unique violation', () => {
    expect(uniqueViolationFields(new Error('boom'))).toBeNull();
    expect(
      uniqueViolationFields(
        new PrismaClientKnownRequestError('Not found', {
          code: 'P2025',
          clientVersion: 'test',
        }),
      ),
    ).toBeNull();
  });

  it('normalizes an array target', () => {
    expect(uniqueViolationFields(uniqueError(['email']))).toEqual(['email']);
  });

  it('normalizes a constraint-name target', () => {
    expect(uniqueViolationFields(uniqueError('users_email_key'))).toEqual([
      'users_email_key',
    ]);
  });

  it('returns an empty list when a unique violation has no target', () => {
    expect(uniqueViolationFields(uniqueError())).toEqual([]);
  });
});

describe('isUniqueViolationOn', () => {
  it('matches a field name case-insensitively', () => {
    expect(isUniqueViolationOn(uniqueError(['email']), 'email')).toBe(true);
    expect(isUniqueViolationOn(uniqueError('users_EMAIL_key'), 'email')).toBe(
      true,
    );
  });

  it('matches inside a constraint name', () => {
    expect(isUniqueViolationOn(uniqueError('users_phone_key'), 'phone')).toBe(
      true,
    );
  });

  it('does not match another field, a missing target, or a different error', () => {
    expect(isUniqueViolationOn(uniqueError(['phone']), 'email')).toBe(false);
    expect(isUniqueViolationOn(uniqueError(), 'email')).toBe(false);
    expect(isUniqueViolationOn(new Error('boom'), 'email')).toBe(false);
  });
});
