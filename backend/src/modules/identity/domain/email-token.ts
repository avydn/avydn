import { createHash, randomBytes } from 'node:crypto';

export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
export const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000;

export type EmailTokenPurpose = 'password_reset' | 'email_verify';

export function generateEmailToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashEmailToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function joinAppUrl(base: string, path: string, token: string): string {
  const url = new URL(path, `${base.replace(/\/+$/, '')}/`);
  url.searchParams.set('token', token);
  return url.toString();
}
