import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';
import { ProfileDomainError } from '../../domain/profile.errors';
import {
  mapPrismaUniqueConflict,
  withProfileUniqueConflict,
} from './map-prisma-unique-error';

function uniqueError(target: string | string[]) {
  return new PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
    meta: { target },
  });
}

describe('mapPrismaUniqueConflict', () => {
  it('maps phone unique violations to CONFLICT', () => {
    expect(() => mapPrismaUniqueConflict(uniqueError(['phone']))).toThrow(
      ProfileDomainError,
    );
    try {
      mapPrismaUniqueConflict(uniqueError('users_phone_key'));
    } catch (error) {
      expect(error).toMatchObject({
        code: 'CONFLICT',
        message: 'Phone number is already in use',
      });
    }
  });

  it('maps invite_code unique violations to CONFLICT', () => {
    try {
      mapPrismaUniqueConflict(uniqueError(['invite_code']));
    } catch (error) {
      expect(error).toMatchObject({
        code: 'CONFLICT',
        message: 'Invite code is already in use',
      });
    }
  });

  it('rethrows non-unique errors', () => {
    expect(() => mapPrismaUniqueConflict(new Error('boom'))).toThrow('boom');
  });

  it('wraps async operations', async () => {
    await expect(
      withProfileUniqueConflict(() => Promise.reject(uniqueError(['phone']))),
    ).rejects.toMatchObject({ code: 'CONFLICT' });

    await expect(
      withProfileUniqueConflict(() => Promise.resolve('ok')),
    ).resolves.toBe('ok');
  });
});
