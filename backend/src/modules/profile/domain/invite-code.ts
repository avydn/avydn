const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVITE_PREFIX = 'NOVIS-';
const INVITE_SUFFIX_LENGTH = 4;

export function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidInviteCodeFormat(code: string): boolean {
  const normalized = normalizeInviteCode(code);
  if (!normalized.startsWith(INVITE_PREFIX)) return false;
  const suffix = normalized.slice(INVITE_PREFIX.length);
  if (suffix.length !== INVITE_SUFFIX_LENGTH) return false;
  return [...suffix].every((ch) => INVITE_ALPHABET.includes(ch));
}

/** Generates a NOVIS-XXXX invite code (cryptographically random when available). */
export function createInviteCode(
  randomInt: (max: number) => number = defaultRandomInt,
): string {
  let suffix = '';
  for (let i = 0; i < INVITE_SUFFIX_LENGTH; i += 1) {
    suffix += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  }
  return `${INVITE_PREFIX}${suffix}`;
}

function defaultRandomInt(max: number): number {
  if (typeof crypto !== 'undefined' && 'getRandomValues' in crypto) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % max;
  }
  return Math.floor(Math.random() * max);
}
