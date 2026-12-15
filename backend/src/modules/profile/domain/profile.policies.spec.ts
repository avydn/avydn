import { ProfileDomainError } from './profile.errors';
import {
  assertParentChildInviteCode,
  assertStudentCompletion,
  assertValidFullName,
  assertValidGrade,
  assertValidPhone,
  normalizePhone,
  requiresTrack,
} from './profile.policies';

describe('profile.policies', () => {
  describe('requiresTrack', () => {
    it('requires track only for grades 10+', () => {
      expect(requiresTrack(9)).toBe(false);
      expect(requiresTrack(10)).toBe(true);
      expect(requiresTrack(12)).toBe(true);
    });
  });

  describe('phone', () => {
    it('normalizes empty phone to null', () => {
      expect(normalizePhone('  ')).toBeNull();
      expect(normalizePhone(undefined)).toBeNull();
    });

    it('accepts Iranian mobiles', () => {
      expect(() => assertValidPhone('09121234567')).not.toThrow();
    });

    it('rejects invalid phones', () => {
      expect(() => assertValidPhone('9121234567')).toThrow(ProfileDomainError);
    });
  });

  describe('assertValidFullName', () => {
    it('rejects short names', () => {
      expect(() => assertValidFullName('آ')).toThrow(ProfileDomainError);
    });
  });

  describe('assertValidGrade', () => {
    it('rejects out-of-range grades', () => {
      expect(() => assertValidGrade(0)).toThrow(ProfileDomainError);
      expect(() => assertValidGrade(13)).toThrow(ProfileDomainError);
    });
  });

  describe('assertStudentCompletion', () => {
    it('requires grade, subjects, and track for upper secondary', () => {
      expect(() => assertStudentCompletion({ subjects: ['math'] })).toThrow(
        ProfileDomainError,
      );

      expect(() =>
        assertStudentCompletion({ grade: 11, subjects: ['math'] }),
      ).toThrow(/track/i);

      const result = assertStudentCompletion({
        grade: 11,
        track: 'experimental',
        subjects: ['math', 'math', 'biology'],
      });
      expect(result).toEqual({
        grade: 11,
        track: 'experimental',
        subjects: ['math', 'biology'],
      });
    });

    it('allows grades 1–9 without track', () => {
      const result = assertStudentCompletion({
        grade: 7,
        subjects: ['persian'],
      });
      expect(result.track).toBeNull();
    });
  });

  describe('assertParentChildInviteCode', () => {
    it('validates invite format', () => {
      expect(assertParentChildInviteCode('novis-9a2k')).toBe('NOVIS-9A2K');
      expect(() => assertParentChildInviteCode('')).toThrow(ProfileDomainError);
      expect(() => assertParentChildInviteCode('BAD')).toThrow(
        ProfileDomainError,
      );
    });
  });
});
