export const MESSAGING_REPOSITORY = Symbol('MESSAGING_REPOSITORY');

export type ThreadParticipantRole = 'student' | 'support' | 'teacher';

export type MessagingMessage = {
  id: string;
  threadId: string;
  senderId: string;
  content: string;
  createdAt: Date;
};

export type MessagingParticipant = {
  threadId: string;
  userId: string;
  role: ThreadParticipantRole;
  lastReadAt: Date | null;
};

export type MessagingThread = {
  id: string;
  subject: string;
  createdByUserId: string;
  lastMessageAt: Date;
  createdAt: Date;
  participants: MessagingParticipant[];
  /** Latest message only; the full history comes from listMessages. */
  lastMessage: MessagingMessage | null;
  /** Messages from other participants newer than the viewer's lastReadAt. */
  unreadCount: number;
};

export type NewThreadInput = {
  id: string;
  subject: string;
  studentId: string;
  supportUserId: string;
  welcomeContent: string;
  now: Date;
};

export type DemoReplyInput = {
  threadId: string;
  supportUserId: string;
  content: string;
  now: Date;
  maxReplies: number;
  minDelayMs: number;
};

export interface MessagingRepository {
  findSupportThread(
    studentId: string,
    supportUserId: string,
  ): Promise<MessagingThread | null>;
  createThread(input: NewThreadInput): Promise<MessagingThread>;
  findForParticipant(
    id: string,
    userId: string,
  ): Promise<MessagingThread | null>;
  listForUser(userId: string): Promise<MessagingThread[]>;
  listMessages(
    threadId: string,
    before: Date | null,
    limit: number,
  ): Promise<MessagingMessage[]>;
  sendMessage(input: {
    id: string;
    threadId: string;
    senderId: string;
    content: string;
    now: Date;
  }): Promise<MessagingMessage>;
  markRead(threadId: string, userId: string, now: Date): Promise<void>;
  applyDemoReply(input: DemoReplyInput): Promise<boolean>;
  simulateReply(input: {
    id: string;
    threadId: string;
    senderId: string;
    content: string;
    now: Date;
  }): Promise<MessagingMessage>;
}
