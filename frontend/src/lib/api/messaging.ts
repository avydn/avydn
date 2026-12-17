import {
  api,
  getApiErrorCode,
  getApiErrorMessage,
} from "@/lib/api/client";
import { readSession } from "@/lib/auth/storage";
import { MessagingError, type DirectMessage, type ThreadSummary } from "@/lib/messaging/types";

function requireSession() {
  if (!readSession()) {
    throw new MessagingError("UNAUTHORIZED", "لطفاً دوباره وارد شوید.");
  }
}

function toError(error: unknown, fallback: string): MessagingError {
  if (error instanceof MessagingError) return error;
  return new MessagingError(
    getApiErrorCode(error) ?? "VALIDATION",
    getApiErrorMessage(error) ?? fallback,
  );
}

export async function openSupportThread(subject?: string) {
  requireSession();
  try {
    const { data, status } = await api.post<{
      thread: ThreadSummary;
      created: boolean;
    }>("/messaging/threads", { subject });
    return { ...data, created: status === 201 };
  } catch (error) {
    throw toError(error, "باز کردن گفتگو ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function listThreads(): Promise<ThreadSummary[]> {
  requireSession();
  try {
    const { data } = await api.get<ThreadSummary[]>("/messaging/threads");
    return data;
  } catch (error) {
    throw toError(error, "بارگذاری پیام‌ها ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getUnreadCount(): Promise<number> {
  const threads = await listThreads();
  return threads.reduce((sum, thread) => sum + thread.unreadCount, 0);
}

export async function listMessages(
  threadId: string,
  limit = 30,
): Promise<DirectMessage[]> {
  requireSession();
  try {
    const { data } = await api.get<DirectMessage[]>(
      `/messaging/threads/${threadId}/messages`,
      { params: { limit } },
    );
    return data;
  } catch (error) {
    throw toError(error, "بارگذاری پیام‌ها ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function sendMessage(
  threadId: string,
  content: string,
): Promise<DirectMessage> {
  requireSession();
  try {
    const { data } = await api.post<DirectMessage>(
      `/messaging/threads/${threadId}/messages`,
      { content },
    );
    return data;
  } catch (error) {
    throw toError(error, "ارسال پیام ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function markThreadRead(threadId: string): Promise<void> {
  requireSession();
  try {
    await api.post(`/messaging/threads/${threadId}/read`);
  } catch (error) {
    throw toError(error, "علامتگذاری پیام ناموفق بود. دوباره تلاش کنید.");
  }
}
