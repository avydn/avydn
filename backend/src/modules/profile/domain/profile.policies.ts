import { ProfileDomainError } from './profile.errors';
import {
  ACADEMIC_TRACKS,
  MAX_GRADE,
  MIN_GRADE,
  UPPER_SECONDARY_MIN_GRADE,
  type AcademicTrack,
  type UpdateProfileCommand,
} from './profile.types';
import { isValidInviteCodeFormat, normalizeInviteCode } from './invite-code';

const PHONE_PATTERN = /^09\d{9}$/;

export function requiresTrack(grade: number): boolean {
  return grade >= UPPER_SECONDARY_MIN_GRADE;
}

export function isAcademicTrack(value: string): value is AcademicTrack {
  return (ACADEMIC_TRACKS as readonly string[]).includes(value);
}

export function normalizePhone(
  phone: string | null | undefined,
): string | null {
  if (phone == null) return null;
  const trimmed = phone.trim();
  if (!trimmed) return null;
  return trimmed;
}

export function assertValidPhone(phone: string | null): void {
  if (phone == null) return;
  if (!PHONE_PATTERN.test(phone)) {
    throw new ProfileDomainError(
      'VALIDATION',
      'Phone must be an Iranian mobile number (09xxxxxxxxx)',
    );
  }
}

export function assertValidFullName(fullName: string): void {
  const trimmed = fullName.trim();
  if (trimmed.length < 2) {
    throw new ProfileDomainError('VALIDATION', 'Full name is required');
  }
  if (trimmed.length > 120) {
    throw new ProfileDomainError('VALIDATION', 'Full name is too long');
  }
}

export function assertValidGrade(grade: number): void {
  if (!Number.isInteger(grade) || grade < MIN_GRADE || grade > MAX_GRADE) {
    throw new ProfileDomainError(
      'VALIDATION',
      `Grade must be an integer between ${MIN_GRADE} and ${MAX_GRADE}`,
    );
  }
}

export function assertStudentCompletion(command: UpdateProfileCommand): {
  grade: number;
  track: AcademicTrack | null;
  subjects: string[];
} {
  if (command.grade == null) {
    throw new ProfileDomainError(
      'VALIDATION',
      'Grade is required for students',
    );
  }
  assertValidGrade(command.grade);

  let track: AcademicTrack | null = null;
  if (requiresTrack(command.grade)) {
    if (!command.track) {
      throw new ProfileDomainError(
        'VALIDATION',
        'Academic track is required for grades 10–12',
      );
    }
    if (!isAcademicTrack(command.track)) {
      throw new ProfileDomainError('VALIDATION', 'Invalid academic track');
    }
    track = command.track;
  }

  const subjects = command.subjects ?? [];
  if (subjects.length === 0) {
    throw new ProfileDomainError(
      'VALIDATION',
      'Select at least one focus subject',
    );
  }
  if (subjects.some((s) => !s || typeof s !== 'string')) {
    throw new ProfileDomainError('VALIDATION', 'Invalid subject id');
  }

  return { grade: command.grade, track, subjects: [...new Set(subjects)] };
}

export function assertParentChildInviteCode(raw: string | undefined): string {
  if (!raw?.trim()) {
    throw new ProfileDomainError(
      'VALIDATION',
      'Child invite code is required for parents',
    );
  }
  const code = normalizeInviteCode(raw);
  if (!isValidInviteCodeFormat(code)) {
    throw new ProfileDomainError(
      'VALIDATION',
      'Invite code must look like NOVIS-XXXXXXXX',
    );
  }
  return code;
}

export function assertBirthYear(year: number | null | undefined): void {
  if (year == null) return;
  const current = new Date().getFullYear();
  if (!Number.isInteger(year) || year < current - 25 || year > current - 4) {
    throw new ProfileDomainError('VALIDATION', 'Birth year is out of range');
  }
}
