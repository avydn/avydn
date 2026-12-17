import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import axios, {
  AxiosError,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import { api, refreshAccessToken } from "./client";
import { clearSession, readSession, writeSession } from "@/lib/auth/storage";
import type { Session, User } from "@/lib/auth/types";
import type { ApiProfile, AuthTokensResponse } from "./types";

const SESSION_KEY = "novis.auth.session";
const REFRESH_LOCK_KEY = "novis.auth.refresh.lock";
const OLD_ACCESS = "access-1";
const OLD_REFRESH = "refresh-1";
const NEW_ACCESS = "access-2";
const NEW_REFRESH = "refresh-2";
const PEER_ACCESS = "access-peer";
const PEER_REFRESH = "refresh-peer";

const user: User = {
  id: "u1",
  email: "student@example.com",
  role: "student",
  emailVerified: true,
  profile: { fullName: "دانش‌آموز تست", subjects: ["math"], completed: true },
  createdAt: "2026-01-01T00:00:00.000Z",
};

function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    token: OLD_ACCESS,
    refreshToken: OLD_REFRESH,
    expiresAt: Date.now() + 3_600_000,
    user,
    ...overrides,
  };
}

const profile: ApiProfile = {
  id: "u1",
  email: "student@example.com",
  phone: null,
  fullName: "دانش‌آموز تست",
  role: "student",
  locale: "fa",
  status: "active",
  emailVerifiedAt: "2026-01-01T00:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  student: {
    grade: 10,
    track: null,
    subjects: ["math"],
    inviteCode: null,
    schoolName: null,
    birthYear: null,
    completed: true,
  },
  parent: null,
};

const refreshPayload: AuthTokensResponse = {
  accessToken: NEW_ACCESS,
  refreshToken: NEW_REFRESH,
  expiresAt: Date.now() + 3_600_000,
  user: profile,
};

type RecordedCall = { url: string; method: string; auth?: string };

type AdapterState = {
  refreshBehavior: "success" | "failure";
  retryUnauthorized: boolean;
  calls: RecordedCall[];
  refreshCalls: number;
};

function readAuthorization(config: InternalAxiosRequestConfig): string | undefined {
  const headers = config.headers as
    | (Record<string, unknown> & {
        get?: (key: string) => unknown;
        toJSON?: () => Record<string, unknown>;
      })
    | undefined;
  if (!headers) return undefined;
  const direct = headers.Authorization ?? headers.authorization;
  if (typeof direct === "string" && direct) return direct;
  const viaGet = headers.get?.("Authorization");
  if (typeof viaGet === "string" && viaGet) return viaGet;
  const json = headers.toJSON?.();
  const value = json?.Authorization ?? json?.authorization;
  return typeof value === "string" ? value : undefined;
}

function ok<T>(
  config: InternalAxiosRequestConfig,
  data: T,
  status = 200,
): AxiosResponse<T> {
  return { data, status, statusText: "OK", headers: {}, config };
}

function fail(
  config: InternalAxiosRequestConfig,
  status: number,
): Promise<never> {
  return Promise.reject(
    new AxiosError(
      `Request failed with status code ${status}`,
      status === 401 ? "ERR_BAD_REQUEST" : "ERR_BAD_RESPONSE",
      config,
      undefined,
      { data: { message: "error" }, status, statusText: "", headers: {}, config },
    ),
  );
}

describe("api client 401 retry and refresh lock", () => {
  const store = new Map<string, string>();
  let state: AdapterState;
  let originalAdapter: typeof axios.defaults.adapter;

  const adapter: AxiosAdapter = async (config) => {
    const url = config.url ?? "";
    const method = (config.method ?? "get").toLowerCase();
    const auth = readAuthorization(config);
    state.calls.push({ url, method, auth });

    // runRefresh posts through the global axios instance, not `api`.
    const isRefreshPost = method === "post" && url.includes("/auth/refresh");
    if (isRefreshPost) {
      state.refreshCalls += 1;
      if (state.refreshBehavior === "failure") {
        return fail(config, 401);
      }
      // Keep the refresh in flight briefly so concurrent 401s overlap it.
      await new Promise((resolve) => setTimeout(resolve, 10));
      return ok(config, refreshPayload);
    }

    if (url.includes("/public")) return ok(config, { ok: true });
    if (url.includes("/boom")) return fail(config, 500);

    if (auth === `Bearer ${NEW_ACCESS}`) {
      if (state.retryUnauthorized) return fail(config, 401);
      return ok(config, { ok: true, url, auth });
    }
    return fail(config, 401);
  };

  beforeEach(() => {
    store.clear();
    state = {
      refreshBehavior: "success",
      retryUnauthorized: false,
      calls: [],
      refreshCalls: 0,
    };
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    });
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    vi.stubGlobal("document", { cookie: "" });

    originalAdapter = axios.defaults.adapter;
    axios.defaults.adapter = adapter;
    api.defaults.adapter = adapter;

    writeSession(makeSession());
  });

  afterEach(() => {
    axios.defaults.adapter = originalAdapter;
    api.defaults.adapter = originalAdapter;
    vi.unstubAllGlobals();
  });

  it("on 401 for a non-excluded path does exactly one refresh and one retry with the new token", async () => {
    const response = await api.get("/protected");

    expect(response.data).toMatchObject({
      ok: true,
      auth: `Bearer ${NEW_ACCESS}`,
    });
    expect(state.refreshCalls).toBe(1);

    const protectedCalls = state.calls.filter(
      (c) => !c.url.includes("/auth/refresh") || c.method !== "post",
    );
    expect(protectedCalls).toHaveLength(2);
    expect(protectedCalls[0]?.auth).toBe(`Bearer ${OLD_ACCESS}`);
    expect(protectedCalls[1]?.auth).toBe(`Bearer ${NEW_ACCESS}`);

    expect(readSession()?.token).toBe(NEW_ACCESS);
    expect(readSession()?.refreshToken).toBe(NEW_REFRESH);
    // The cross-tab lock is released after a successful refresh.
    expect(store.has(REFRESH_LOCK_KEY)).toBe(false);
  });

  it.each([
    "/auth/login",
    "/auth/register",
    "/auth/refresh",
    "/auth/logout",
    "/auth/password/reset",
    "/auth/email/verify",
    "/auth/login/?next=/dashboard",
    "/auth/password/reset?x=1",
  ])("on 401 for excluded path %s does not refresh and does not retry", async (url) => {
    await expect(api.get(url)).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(state.refreshCalls).toBe(0);
    // Only the original request reached the adapter: no retry.
    expect(state.calls).toHaveLength(1);
    // An excluded 401 must not clear the existing session.
    expect(readSession()?.token).toBe(OLD_ACCESS);
    expect(store.has(SESSION_KEY)).toBe(true);
  });

  it.each([
    // `/auth/login` only as a substring of another path segment or of the query.
    "/auth/login-history",
    "/exams?next=/auth/login",
    "/exams#/auth/login",
  ])("on 401 for %s it still refreshes once and retries", async (url) => {
    const response = await api.get(url);

    expect(response.data).toMatchObject({ auth: `Bearer ${NEW_ACCESS}` });
    expect(state.refreshCalls).toBe(1);
    // Original request + retry, not a skipped refresh.
    expect(state.calls.filter((call) => call.url === url)).toHaveLength(2);
  });

  it("two concurrent 401s share exactly one refresh and both retry with the new token", async () => {
    const [first, second] = await Promise.all([
      api.get("/first"),
      api.get("/second"),
    ]);

    expect(first.data).toMatchObject({ auth: `Bearer ${NEW_ACCESS}` });
    expect(second.data).toMatchObject({ auth: `Bearer ${NEW_ACCESS}` });
    expect(state.refreshCalls).toBe(1);

    const retries = state.calls.filter(
      (c) => c.auth === `Bearer ${NEW_ACCESS}`,
    );
    expect(retries).toHaveLength(2);
  });

  it("failed refresh returns the original 401 error and clears the session without retrying", async () => {
    state.refreshBehavior = "failure";

    let caught: unknown;
    try {
      await api.get("/protected");
    } catch (error) {
      caught = error;
    }

    expect(axios.isAxiosError(caught)).toBe(true);
    const axiosError = caught as AxiosError;
    expect(axiosError.response?.status).toBe(401);
    // The original request error, not the refresh request error.
    expect(axiosError.config?.url).toContain("/protected");
    expect(state.refreshCalls).toBe(1);
    // No retry of the original request after a failed refresh.
    expect(state.calls.filter((c) => c.url.includes("/protected"))).toHaveLength(1);
    expect(readSession()).toBeNull();
    expect(store.has(SESSION_KEY)).toBe(false);
  });

  it("when the retry also returns 401 it neither refreshes nor retries a second time", async () => {
    state.retryUnauthorized = true;

    await expect(api.get("/protected")).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(state.refreshCalls).toBe(1);
    expect(state.calls.filter((c) => c.url.includes("/protected"))).toHaveLength(2);
  });

  it("on non-401 errors it does not refresh", async () => {
    await expect(api.get("/boom")).rejects.toMatchObject({
      response: { status: 500 },
    });

    expect(state.refreshCalls).toBe(0);
    expect(readSession()?.token).toBe(OLD_ACCESS);
  });

  it("refreshAccessToken waits for a peer tab refresh instead of posting when the lock is held", async () => {
    store.set(REFRESH_LOCK_KEY, String(Date.now() + 60_000));
    setTimeout(() => {
      writeSession(
        makeSession({ token: PEER_ACCESS, refreshToken: PEER_REFRESH }),
      );
    }, 80);

    const session = await refreshAccessToken();

    expect(session?.token).toBe(PEER_ACCESS);
    expect(session?.refreshToken).toBe(PEER_REFRESH);
    expect(state.refreshCalls).toBe(0);
  });

  it("request interceptor attaches the stored access token and omits it without a session", async () => {
    await api.get("/public");
    expect(state.calls.at(-1)?.auth).toBe(`Bearer ${OLD_ACCESS}`);

    clearSession();
    await api.get("/public");
    expect(state.calls.at(-1)?.auth).toBeUndefined();
  });
});
