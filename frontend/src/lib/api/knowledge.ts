import {
  api,
  getApiErrorCode,
  getApiErrorMessage,
} from "@/lib/api/client";
import { readSession } from "@/lib/auth/storage";
import {
  KnowledgeError,
  type CreateKnowledgeTextInput,
  type KnowledgeDocument,
  type KnowledgeList,
  type KnowledgeQuery,
  type KnowledgeSearchResult,
} from "@/lib/knowledge/types";

function requireSession() {
  if (!readSession()) {
    throw new KnowledgeError("UNAUTHORIZED", "لطفاً دوباره وارد شوید.");
  }
}

function toKnowledgeError(error: unknown, fallback: string): KnowledgeError {
  if (error instanceof KnowledgeError) return error;
  return new KnowledgeError(
    getApiErrorCode(error) ?? "VALIDATION",
    getApiErrorMessage(error) ?? fallback,
  );
}

export async function listKnowledgeDocuments(
  query: KnowledgeQuery = {},
): Promise<KnowledgeList> {
  requireSession();
  try {
    const { data } = await api.get<KnowledgeList>("/knowledge/documents", {
      params: query,
    });
    return data;
  } catch (error) {
    throw toKnowledgeError(error, "بارگذاری دانشنامه ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getKnowledgeDocument(
  id: string,
): Promise<KnowledgeDocument> {
  requireSession();
  try {
    const { data } = await api.get<KnowledgeDocument>(
      `/knowledge/documents/${id}`,
    );
    return data;
  } catch (error) {
    throw toKnowledgeError(error, "سند پیدا نشد.");
  }
}

export async function createTextDocument(
  input: CreateKnowledgeTextInput,
): Promise<KnowledgeDocument> {
  requireSession();
  try {
    const { data } = await api.post<KnowledgeDocument>(
      "/knowledge/documents/text",
      input,
    );
    return data;
  } catch (error) {
    throw toKnowledgeError(error, "ذخیره متن ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function uploadKnowledgeFile(
  file: File,
  meta: { title: string; subject: string; grade?: number; track?: string },
): Promise<KnowledgeDocument> {
  requireSession();
  const body = new FormData();
  body.append("file", file);
  body.append("title", meta.title);
  body.append("subject", meta.subject);
  if (meta.grade) body.append("grade", String(meta.grade));
  if (meta.track) body.append("track", meta.track);
  try {
    const { data } = await api.post<KnowledgeDocument>(
      "/knowledge/documents",
      body,
      { timeout: 120_000 },
    );
    return data;
  } catch (error) {
    throw toKnowledgeError(error, "آپلود سند ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function reindexKnowledgeDocument(
  id: string,
): Promise<KnowledgeDocument> {
  requireSession();
  try {
    const { data } = await api.post<KnowledgeDocument>(
      `/knowledge/documents/${id}/reindex`,
    );
    return data;
  } catch (error) {
    throw toKnowledgeError(error, "بازسازی سند ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function deleteKnowledgeDocument(id: string): Promise<void> {
  requireSession();
  try {
    await api.delete(`/knowledge/documents/${id}`);
  } catch (error) {
    throw toKnowledgeError(error, "حذف سند ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function searchKnowledge(input: {
  query: string;
  subject?: string;
  grade?: number;
}): Promise<KnowledgeSearchResult> {
  requireSession();
  try {
    const { data } = await api.post<KnowledgeSearchResult>(
      "/knowledge/search",
      input,
    );
    return data;
  } catch (error) {
    throw toKnowledgeError(error, "جستجو ناموفق بود. دوباره تلاش کنید.");
  }
}
