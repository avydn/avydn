import { generateEmailToken, hashEmailToken, joinAppUrl } from './email-token';

describe('email tokens', () => {
  it('stores a hash, not the raw token', () => {
    const token = generateEmailToken();
    const hashed = hashEmailToken(token);
    expect(token.length).toBeGreaterThanOrEqual(32);
    expect(hashed).toHaveLength(64);
    expect(hashed).not.toBe(token);
    expect(generateEmailToken()).not.toBe(token);
  });

  it('builds frontend links with the raw token as a query param', () => {
    expect(
      joinAppUrl('http://localhost:3000', '/reset-password', 'plain-token'),
    ).toBe('http://localhost:3000/reset-password?token=plain-token');
    expect(
      joinAppUrl('http://localhost:3000/', '/verify-email', 'plain-token'),
    ).toBe('http://localhost:3000/verify-email?token=plain-token');
  });
});
