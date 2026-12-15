import * as bcrypt from 'bcrypt';
import { IdentityDomainError } from './identity.errors';

const BCRYPT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 8;

export function assertStrongPassword(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new IdentityDomainError(
      'WEAK_PASSWORD',
      'Password must be at least 8 characters',
    );
  }
}

export async function hashPassword(password: string): Promise<string> {
  assertStrongPassword(password);
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  passwordHash: string | null | undefined,
): Promise<boolean> {
  if (!passwordHash) return false;
  return bcrypt.compare(password, passwordHash);
}
