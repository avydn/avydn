import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client';

function targetFields(error: PrismaClientKnownRequestError): string[] {
  const target = error.meta?.target;
  if (Array.isArray(target)) return target.map(String);
  if (typeof target === 'string') return [target];
  return [];
}

/**
 * Fields (or constraint names) behind a Prisma P2002 unique violation.
 * Returns null when the error is not a unique violation; a unique violation
 * without a reported target yields an empty list.
 */
export function uniqueViolationFields(error: unknown): string[] | null {
  if (
    error instanceof PrismaClientKnownRequestError &&
    error.code === 'P2002'
  ) {
    return targetFields(error);
  }
  return null;
}

/** Whether a Prisma unique violation points at the given field or constraint. */
export function isUniqueViolationOn(error: unknown, field: string): boolean {
  const fields = uniqueViolationFields(error);
  if (!fields) return false;
  const needle = field.toLowerCase();
  return fields.some((name) => name.toLowerCase().includes(needle));
}
