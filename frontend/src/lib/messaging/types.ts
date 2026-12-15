export type ThreadParticipant = {
  userId: string;
  role: "student" | "support" | "teacher";
  displayName: string;
};

export type ThreadSummary = {
  id: string;
  subject: string;
  lastMessageAt: string;
  unreadCount: number;
  preview: string;
  participants: ThreadParticipant[];
};

export type DirectMessage = {
  id: string;
  senderId: string;
  content: string;
  createdAt: string;
};

export class MessagingError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "MessagingError";
    this.code = code;
  }
}
