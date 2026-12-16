import {
  api,
  getApiErrorCode,
  getApiErrorMessage,
  refreshAccessToken,
} from "@/lib/api/client";
import { readSession } from "@/lib/auth/storage";
import {
  ChatError,
  type ChatCitation,
  type ChatErrorCode,
  type ChatToolStatus,
  type Conversation,
  type ConversationPage,
  type ConversationSummary,
  type CreateConversationInput,
  type DailyUsage,
  type OcrStatusView,
  type SendMessageInput,
  type UploadedAttachment,
} from "@/lib/chat/types";
import { CHAT_INCOMPLETE_RESPONSE_MESSAGE } from "@/lib/chat/stream-stall";

const CHAT_TIMEOUT_MS = 90_000;
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";
const STREAM_API_BASE_URL =
  process.env.NEXT_PUBLIC_API_STREAM_URL ?? API_BASE_URL;

const CHAT_ERROR_CODES: ChatErrorCode[] = [
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "VALIDATION",
  "DAILY_LIMIT",
  "EMPTY",
  "LLM_UNAVAILABLE",
  "STORAGE_UNAVAILABLE",
  "RATE_LIMIT",
];

function isChatErrorCode(value: string | undefined): value is ChatErrorCode {
  return Boolean(value && CHAT_ERROR_CODES.includes(value as ChatErrorCode));
}

function requireSession() {
  const session = readSession();
  if (!session) {
    throw new ChatError("UNAUTHORIZED", "لطفاً دوباره وارد شوید.");
  }
  return session;
}

function toChatError(error: unknown, fallback: string): ChatError {
  if (error instanceof ChatError) return error;
  const code = getApiErrorCode(error);
  const message = getApiErrorMessage(error) ?? fallback;
  return new ChatError(isChatErrorCode(code) ? code : "VALIDATION", message);
}

export async function listConversations(): Promise<ConversationSummary[]> {
  requireSession();
  try {
    const { data } = await api.get<ConversationSummary[]>("/conversations");
    return data;
  } catch (error) {
    throw toChatError(error, "بارگذاری تاریخچه ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function listConversationsPage(query: {
  q?: string;
  page?: number;
  pageSize?: number;
  archived?: boolean;
}): Promise<ConversationPage> {
  requireSession();
  try {
    const { data } = await api.get<ConversationPage>("/conversations", {
      params: query,
    });
    return data;
  } catch (error) {
    throw toChatError(error, "بارگذاری تاریخچه ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function updateConversation(
  conversationId: string,
  patch: { title?: string; archived?: boolean },
): Promise<Conversation> {
  requireSession();
  try {
    const { data } = await api.patch<Conversation>(
      `/conversations/${conversationId}`,
      patch,
    );
    return data;
  } catch (error) {
    throw toChatError(error, "ویرایش گفتگو ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function exportConversation(conversationId: string): Promise<void> {
  requireSession();
  try {
    const response = await api.get<string>(`/conversations/${conversationId}/export`, {
      responseType: "text",
    });
    const blob = new Blob([response.data], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `novis-chat-${conversationId.slice(0, 8)}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    throw toChatError(error, "دریافت گفتگو ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getConversation(
  conversationId: string,
): Promise<Conversation> {
  requireSession();
  try {
    const { data } = await api.get<Conversation>(
      `/conversations/${conversationId}`,
    );
    return data;
  } catch (error) {
    throw toChatError(error, "گفتگو پیدا نشد.");
  }
}

export async function getDailyUsage(): Promise<DailyUsage> {
  requireSession();
  try {
    const { data } = await api.get<DailyUsage>("/conversations/quota");
    return {
      date: data.date,
      used: data.used,
      limit: data.limit,
      planCode: data.planCode ?? "free",
      status: data.status,
      endsAt: data.endsAt ?? null,
      expiringSoon: data.expiringSoon ?? false,
    };
  } catch (error) {
    throw toChatError(error, "دریافت سهمیه روزانه ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function createConversation(
  input: CreateConversationInput,
): Promise<Conversation> {
  requireSession();
  try {
    const { data } = await api.post<Conversation>(
      "/conversations",
      {
        subject: input.subject,
        firstMessage: input.firstMessage,
      },
      { timeout: CHAT_TIMEOUT_MS },
    );
    return data;
  } catch (error) {
    throw toChatError(error, "شروع گفتگو ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function uploadAttachment(
  conversationId: string,
  file: File,
): Promise<UploadedAttachment> {
  requireSession();
  const body = new FormData();
  body.append("file", file);
  try {
    const { data } = await api.post<UploadedAttachment>(
      `/conversations/${conversationId}/attachments`,
      body,
      { timeout: CHAT_TIMEOUT_MS },
    );
    return data;
  } catch (error) {
    throw toChatError(error, "آپلود عکس ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getOcrStatus(
  conversationId: string,
  attachmentId: string,
): Promise<OcrStatusView> {
  requireSession();
  try {
    const { data } = await api.get<OcrStatusView>(
      `/conversations/${conversationId}/attachments/${attachmentId}/ocr-status`,
    );
    return data;
  } catch (error) {
    throw toChatError(error, "وضعیت خواندن متن عکس دریافت نشد.");
  }
}

export type StreamMessageHandlers = {
  onOcr?: (status: "pending" | "ok" | "failed", message: string) => void;
  onToken?: (text: string) => void;
  onTool?: (status: ChatToolStatus) => void;
  onCitations?: (items: ChatCitation[]) => void;
};

export async function sendMessageStream(
  input: SendMessageInput,
  handlers: StreamMessageHandlers = {},
  // Optional per-turn abort signal (#38): when aborted the fetch and any
  // in-flight read reject with AbortError. Callers that pass none keep
  // the previous behavior.
  signal?: AbortSignal,
): Promise<Conversation> {
  const session = requireSession();
  const url = `${STREAM_API_BASE_URL}/conversations/${input.conversationId}/messages`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${session.token}`,
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };

  let response = await fetch(url, {
    method: "POST",
    headers,
    signal,
    body: JSON.stringify({
      content: input.content,
      attachmentIds: input.attachmentIds,
    }),
  });

  if (response.status === 401) {
    const next = await refreshAccessToken();
    if (!next) {
      throw new ChatError("UNAUTHORIZED", "لطفاً دوباره وارد شوید.");
    }
    response = await fetch(url, {
      method: "POST",
      headers: {
        ...headers,
        Authorization: `Bearer ${next.token}`,
      },
      signal,
      body: JSON.stringify({
        content: input.content,
        attachmentIds: input.attachmentIds,
      }),
    });
  }

  if (!response.ok || !response.body) {
    let code: ChatErrorCode = "VALIDATION";
    let message = "ارسال پیام ناموفق بود. دوباره تلاش کنید.";
    try {
      const payload = (await response.json()) as {
        code?: string;
        message?: string;
      };
      if (isChatErrorCode(payload.code)) code = payload.code;
      if (payload.message) message = payload.message;
    } catch {
      /* keep fallback */
    }
    throw new ChatError(code, message);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let doneConversation: Conversation | null = null;
  let streamError: ChatError | null = null;

  const consumeBlock = (block: string) => {
    let event = "message";
    const dataLines: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    if (dataLines.length === 0) return;
    const payload = JSON.parse(dataLines.join("\n")) as Record<string, unknown>;
    if (event === "ocr") {
      const status =
        payload.status === "failed"
          ? "failed"
          : payload.status === "pending"
            ? "pending"
            : "ok";
      handlers.onOcr?.(status, String(payload.message ?? ""));
    } else if (event === "tool") {
      const status = payload.status === "done" ? "done" : "start";
      handlers.onTool?.({ name: String(payload.name ?? ""), status });
    } else if (event === "citations") {
      if (Array.isArray(payload.items)) {
        handlers.onCitations?.(payload.items as ChatCitation[]);
      }
    } else if (event === "token") {
      handlers.onToken?.(String(payload.text ?? ""));
    } else if (event === "done") {
      doneConversation = payload as unknown as Conversation;
    } else if (event === "error") {
      const code = String(payload.code ?? "LLM_UNAVAILABLE");
      streamError = new ChatError(
        isChatErrorCode(code) ? code : "LLM_UNAVAILABLE",
        String(payload.message ?? "ارسال پیام ناموفق بود. دوباره تلاش کنید."),
      );
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) consumeBlock(block);
  }
  if (buffer.trim()) consumeBlock(buffer);

  if (streamError) throw streamError;
  if (!doneConversation) {
    throw new ChatError("LLM_UNAVAILABLE", CHAT_INCOMPLETE_RESPONSE_MESSAGE);
  }
  return doneConversation;
}

export async function deleteConversation(
  conversationId: string,
): Promise<void> {
  requireSession();
  try {
    await api.delete(`/conversations/${conversationId}`);
  } catch (error) {
    throw toChatError(error, "حذف گفتگو ناموفق بود. دوباره تلاش کنید.");
  }
}
