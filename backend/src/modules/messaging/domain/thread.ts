import type { ThreadParticipantRole } from '../infrastructure/persistence/messaging.repository';

export type MessageRecord = {
  id: string;
  threadId: string;
  senderId: string;
  content: string;
  createdAt: Date;
};

export type ParticipantRecord = {
  userId: string;
  role: ThreadParticipantRole;
  lastReadAt: Date | null;
  displayName: string;
};

export function isParticipant(
  thread: { participants: Array<{ userId: string }> },
  userId: string,
): boolean {
  return thread.participants.some(
    (participant) => participant.userId === userId,
  );
}

export function assertParticipant(
  thread: { participants: Array<{ userId: string }> },
  userId: string,
): void {
  if (!isParticipant(thread, userId)) {
    throw new Error('NOT_FOUND');
  }
}

/** Pure rule mirrored by the SQL unread count in the Prisma repository. */
export function unreadCount(
  messages: Array<Pick<MessageRecord, 'senderId' | 'createdAt'>>,
  lastReadAt: Date | null,
  userId: string,
): number {
  return messages.filter(
    (message) =>
      message.senderId !== userId &&
      (!lastReadAt || message.createdAt > lastReadAt),
  ).length;
}

export const DEMO_REPLIES = [
  'پیامتان را دریافت کردم. در اولین فرصت جزئیات بیشتری از تمرین مورد نظرتان بفرستید.',
  'پیشنهاد میکنم ابتدا مثال سادهای از همان مبحث حل کنید و نتیجه را با من به اشتراک بگذارید.',
  'اگر صفحهای از کتاب مدنظرتان هست، شماره آن را هم بنویسید تا دقیقتر کمک کنم.',
] as const;

export const MAX_DEMO_REPLIES = 3;
export const DEMO_REPLY_DELAY_MS = 4000;
