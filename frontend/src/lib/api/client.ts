import axios, {
  type AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from "axios";
import { clearSession, readSession, writeSession } from "@/lib/auth/storage";
import type { Session } from "@/lib/auth/types";
import {
  mapApiProfileToUser,
  type AuthTokensResponse,
} from "@/lib/api/types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";
const REFRESH_LOCK_KEY = "novis.auth.refresh.lock";
const REFRESH_LOCK_TTL_MS = 10_000;
const REFRESH_LOCK_POLL_MS = 50;

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };

let refreshPromise: Promise<Session | null> | null = null;

export const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20_000,
});

api.interceptors.request.use((config) => {
  const session = readSession();
  if (session?.token) {
    config.headers.Authorization = `Bearer ${session.token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetryConfig | undefined;
    const status = error.response?.status;
    const url = config?.url ?? "";

    const skipRefresh =
      !config ||
      status !== 401 ||
      config._retry ||
      url.includes("/auth/login") ||
      url.includes("/auth/register") ||
      url.includes("/auth/refresh") ||
      url.includes("/auth/logout") ||
      url.includes("/auth/password") ||
      url.includes("/auth/email/verify");

    if (skipRefresh) {
      return Promise.reject(error);
    }

    config._retry = true;
    const previousToken = readSession()?.token;

    try {
      const next = await refreshAccessToken();
      if (!next) {
        const latest = readSession();
        if (latest?.token && latest.token !== previousToken) {
          config.headers.Authorization = `Bearer ${latest.token}`;
          return api.request(config);
        }
        clearSession();
        return Promise.reject(error);
      }
      config.headers.Authorization = `Bearer ${next.token}`;
      return api.request(config);
    } catch (refreshError) {
      const latest = readSession();
      if (latest?.token && latest.token !== previousToken) {
        config.headers.Authorization = `Bearer ${latest.token}`;
        return api.request(config);
      }
      clearSession();
      return Promise.reject(refreshError);
    }
  },
);

export function tokensToSession(payload: AuthTokensResponse): Session {
  return {
    token: payload.accessToken,
    refreshToken: payload.refreshToken,
    expiresAt: payload.expiresAt,
    user: mapApiProfileToUser(payload.user),
  };
}

export async function refreshAccessToken(): Promise<Session | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = runRefresh().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

async function runRefresh(): Promise<Session | null> {
  const current = readSession();
  if (!current?.refreshToken) return null;

  if (!acquireRefreshLock()) {
    const peer = await waitForPeerRefresh(current.refreshToken);
    if (peer) return peer;
    if (!acquireRefreshLock()) {
      const latest = readSession();
      if (latest?.refreshToken && latest.refreshToken !== current.refreshToken) {
        return latest;
      }
      return null;
    }
  }

  try {
    const latest = readSession();
    if (!latest?.refreshToken) return null;
    if (latest.refreshToken !== current.refreshToken) return latest;

    const { data } = await axios.post<AuthTokensResponse>(
      `${API_BASE_URL}/auth/refresh`,
      { refreshToken: latest.refreshToken },
      { headers: { "Content-Type": "application/json" }, timeout: 20_000 },
    );

    const session = tokensToSession(data);
    writeSession(session);
    return session;
  } catch {
    const latest = readSession();
    if (latest?.refreshToken && latest.refreshToken !== current.refreshToken) {
      return latest;
    }
    return null;
  } finally {
    releaseRefreshLock();
  }
}

function readLockExpiry(): number {
  if (typeof window === "undefined") return 0;
  const raw = localStorage.getItem(REFRESH_LOCK_KEY);
  const until = raw ? Number(raw) : 0;
  return Number.isFinite(until) ? until : 0;
}

function acquireRefreshLock(): boolean {
  if (typeof window === "undefined") return true;
  const now = Date.now();
  if (readLockExpiry() > now) return false;
  localStorage.setItem(REFRESH_LOCK_KEY, String(now + REFRESH_LOCK_TTL_MS));
  return true;
}

function releaseRefreshLock() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(REFRESH_LOCK_KEY);
}

async function waitForPeerRefresh(
  previousRefreshToken: string,
): Promise<Session | null> {
  const deadline = Date.now() + REFRESH_LOCK_TTL_MS;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, REFRESH_LOCK_POLL_MS));
    const session = readSession();
    if (session?.refreshToken && session.refreshToken !== previousRefreshToken) {
      return session;
    }
    if (readLockExpiry() <= Date.now()) break;
  }
  const session = readSession();
  if (session?.refreshToken && session.refreshToken !== previousRefreshToken) {
    return session;
  }
  return null;
}

export function getApiErrorCode(error: unknown): string | undefined {
  if (!axios.isAxiosError(error)) return undefined;
  const data = error.response?.data as { code?: string } | undefined;
  return data?.code;
}

export function getApiErrorMessage(error: unknown): string | undefined {
  if (!axios.isAxiosError(error)) return undefined;
  const data = error.response?.data as { message?: string | string[] } | undefined;
  if (!data?.message) return undefined;
  return Array.isArray(data.message) ? data.message[0] : data.message;
}
