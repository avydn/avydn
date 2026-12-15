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

export type ThreadRecord = {
  id: string;
  subject: string;
  createdByUserId: string;
  lastMessageAt: Date;
  createdAt: Date;
  participants: Array<
    Pick<ParticipantRecord, 'userId' | 'role' | 'lastReadAt'>
  >;
  messages: MessageRecord[];
};

export function isParticipant(thread: ThreadRecord, userId: string): boolean {
  return thread.participants.some(
    (participant) => participant.userId === userId,
  );
}

export function assertParticipant(thread: ThreadRecord, userId: string): void {
  if (!isParticipant(thread, userId)) {
    throw new Error('NOT_FOUND');
  }
}

export function unreadCount(
  thread: Pick<ThreadRecord, 'messages' | 'participants'>,
  userId: string,
): number {
  const participant = thread.participants.find(
    (item) => item.userId === userId,
  );
  if (!participant) return 0;
  return thread.messages.filter(
    (message) =>
      message.senderId !== userId &&
      (!participant.lastReadAt || message.createdAt > participant.lastReadAt),
  ).length;
}

export const DEMO_REPLIES = [
  'پیامتان را دریافت کردم. در اولین فرصت جزئیات بیشتری از تمرین مورد نظرتان بفرستید.',
  'پیشنهاد میکنم ابتدا مثال سادهای از همان مبحث حل کنید و نتیجه را با من به اشتراک بگذارید.',
  'اگر صفحهای از کتاب مدنظرتان هست، شماره آن را هم بنویسید تا دقیقتر کمک کنم.',
] as const;

export const MAX_DEMO_REPLIES = 3;
export const DEMO_REPLY_DELAY_MS = 4000;
