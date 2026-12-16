import {
  createInviteCode,
  isValidInviteCodeFormat,
  normalizeInviteCode,
} from './invite-code';

describe('invite-code', () => {
  it('normalizes invite codes to uppercase trimmed form', () => {
    expect(normalizeInviteCode('  novis-9a2k ')).toBe('NOVIS-9A2K');
  });

  it('validates the 8-character NOVIS-XXXXXXXX format (#23)', () => {
    expect(isValidInviteCodeFormat('NOVIS-9A2K4B8C')).toBe(true);
    expect(isValidInviteCodeFormat('novis-9a2k4b8c')).toBe(true);
    expect(isValidInviteCodeFormat('NOVIS-9A2K4B8')).toBe(false); // 7 chars
    expect(isValidInviteCodeFormat('NOVIS-9A2K4B8CX')).toBe(false); // 9 chars
    expect(isValidInviteCodeFormat('NOVIS-9A2K4B8I')).toBe(false); // I not in alphabet
    expect(isValidInviteCodeFormat('INVITE-9A2K4B8C')).toBe(false);
  });

  it('still accepts legacy 4-character codes so issued codes keep working (#23)', () => {
    expect(isValidInviteCodeFormat('NOVIS-9A2K')).toBe(true);
    expect(isValidInviteCodeFormat('novis-9a2k')).toBe(true);
    expect(isValidInviteCodeFormat('NOVIS-9A2')).toBe(false);
    expect(isValidInviteCodeFormat('NOVIS-9A2I')).toBe(false); // I not in alphabet
  });

  it('creates 8-character codes with injectable randomness', () => {
    let i = 0;
    const code = createInviteCode(() => {
      const value = i;
      i += 1;
      return value;
    });
    expect(code).toBe('NOVIS-ABCDEFGH');
    expect(code).toMatch(/^NOVIS-[A-Z0-9]{8}$/);
    expect(isValidInviteCodeFormat(code)).toBe(true);
  });

  it('creates 8-character codes by default (32^8 combinations)', () => {
    for (let i = 0; i < 20; i += 1) {
      expect(createInviteCode()).toMatch(
        /^NOVIS-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/,
      );
    }
  });
});
