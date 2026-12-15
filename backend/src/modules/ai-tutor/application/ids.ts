import { randomUUID } from 'node:crypto';
import type { NewMessageInput } from '../infrastructure/persistence/conversation.repository';

export function newId(): string {
  return randomUUID();
}

export function toMessageInput(
  role: NewMessageInput['role'],
  content: string,
  at = new Date(),
  metaJson?: unknown,
): NewMessageInput {
  return {
    id: newId(),
    role,
    content,
    createdAt: at,
    ...(metaJson !== undefined ? { metaJson } : {}),
  };
}
