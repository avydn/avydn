import {
  createInviteCode,
  isValidInviteCodeFormat,
  normalizeInviteCode,
} from './invite-code';

describe('invite-code', () => {
  it('normalizes invite codes to uppercase trimmed form', () => {
    expect(normalizeInviteCode('  novis-9a2k ')).toBe('NOVIS-9A2K');
  });

  it('validates NOVIS-XXXX format', () => {
    expect(isValidInviteCodeFormat('NOVIS-9A2K')).toBe(true);
    expect(isValidInviteCodeFormat('novis-9a2k')).toBe(true);
    expect(isValidInviteCodeFormat('NOVIS-9A2')).toBe(false);
    expect(isValidInviteCodeFormat('INVITE-9A2K')).toBe(false);
    expect(isValidInviteCodeFormat('NOVIS-9A2I')).toBe(false); // I not in alphabet
  });

  it('creates codes with injectable randomness', () => {
    let i = 0;
    const code = createInviteCode(() => {
      const value = i;
      i += 1;
      return value;
    });
    expect(code).toBe('NOVIS-ABCD');
    expect(isValidInviteCodeFormat(code)).toBe(true);
  });
});
