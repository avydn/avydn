import type { CreateKnowledgeTextInput } from "./types";

export type FileUploadMeta = {
  title: string;
  subject: string;
  grade?: number;
  track?: string;
};

export type KnowledgeSearchInput = {
  query: string;
  subject?: string;
  grade?: number;
};

/**
 * Turns a form field value into the optional numeric grade the API expects.
 * Empty input means "no grade filter" and is sent as `undefined`.
 */
export function parseGrade(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function withGrade<T extends object>(base: T, grade: string): T & { grade?: number } {
  const parsed = parseGrade(grade);
  return parsed === undefined ? base : { ...base, grade: parsed };
}

export function buildTextDocumentInput(input: {
  title: string;
  subject: string;
  grade: string;
  content: string;
}): CreateKnowledgeTextInput {
  return withGrade(
    { title: input.title, subject: input.subject, content: input.content },
    input.grade,
  );
}

export function buildFileUploadMeta(input: {
  title: string;
  subject: string;
  grade: string;
}): FileUploadMeta {
  return withGrade(
    { title: input.title, subject: input.subject },
    input.grade,
  );
}

export function buildSearchInput(input: {
  query: string;
  subject: string;
  grade: string;
}): KnowledgeSearchInput {
  return withGrade(
    {
      query: input.query,
      ...(input.subject ? { subject: input.subject } : {}),
    },
    input.grade,
  );
}
