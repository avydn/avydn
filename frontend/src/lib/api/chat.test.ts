import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Conversation } from "@/lib/chat/types";

// Isolate the stream function from the axios client: the 401 refresh is
// stubbed, HTTP helpers are unused on this path, and the session reader
// returns a fixed token (chat.ts only reads `session.token` here).
const mocks = vi.hoisted(() => ({
  refreshAccessToken: vi.fn(),
}));

vi.mock("@/lib/api/client", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  getApiErrorCode: () => undefined,
  getApiErrorMessage: () => undefined,
  refreshAccessToken: mocks.refreshAccessToken,
}));

vi.mock("@/lib/auth/storage", () => ({
  readSession: () => ({
    token: "access-1",
    refreshToken: "refresh-1",
    expiresAt: Date.now() + 3_600_000,
    user: { id: "u1" },
  }),
}));

import { sendMessageStream } from "./chat";
import { ChatError } from "@/lib/chat/types";
import { CHAT_INCOMPLETE_RESPONSE_MESSAGE } from "@/lib/chat/stream-stall";

const DONE_CONVERSATION: Conversation = {
  id: "c1",
  userId: "u1",
  subject: "math",
  title: "گفتگو",
  messages: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function sseBody(...blocks: string[]): string {
  return blocks
    .map((block) => {
      const separator = block.indexOf("\n");
      return separator === -1
        ? block
        : `${block.slice(0, separator)}\n${block.slice(separator + 1)}\n\n`;
    })
    .join("");
}

function okSseResponse(bodyText: string): Response {
  const bytes = new TextEncoder().encode(bodyText);
  let sent = false;
  return {
    ok: true,
    status: 200,
    body: {
      getReader: () => ({
        read: async () =>
          sent
            ? { done: true, value: undefined }
            : ((sent = true), { done: false, value: bytes }),
      }),
    },
  } as unknown as Response;
}

function unauthorizedResponse(): Response {
  return {
    ok: false,
    status: 401,
    body: null,
    json: async () => ({}),
  } as unknown as Response;
}

type FetchInit = RequestInit & { signal?: AbortSignal };

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

/** Emulates a browser fetch: rejects AbortError when the signal aborts. */
function browserLikeFetch(
  respond: (call: number, init: FetchInit | undefined) => Promise<Response>,
) {
  return vi.fn(async (url: unknown, init?: FetchInit) => {
    void url;
    if (init?.signal?.aborted) throw abortError();
    return respond(0, init);
  });
}

function fetchInitOf(mock: ReturnType<typeof browserLikeFetch>, call = 0) {
  const args = mock.mock.calls[call] as unknown[] | undefined;
  return args?.[1] as FetchInit | undefined;
}

const INPUT = { conversationId: "c1", content: "سلام" };

describe("sendMessageStream AbortSignal (#38)", () => {
  beforeEach(() => {
    mocks.refreshAccessToken.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubFetch(mock: ReturnType<typeof browserLikeFetch>) {
    vi.stubGlobal("fetch", mock);
    return mock;
  }

  it("passes the caller signal to fetch and streams tokens to done", async () => {
    const controller = new AbortController();
    const fetchMock = stubFetch(
      browserLikeFetch(async () =>
        okSseResponse(
          sseBody(
            'event: token\ndata: {"text":"سلام"}',
            `event: done\ndata: ${JSON.stringify(DONE_CONVERSATION)}`,
          ),
        ),
      ),
    );
    const onToken = vi.fn();

    const result = await sendMessageStream(INPUT, { onToken }, controller.signal);

    expect(result.id).toBe("c1");
    expect(onToken).toHaveBeenCalledWith("سلام");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchInitOf(fetchMock)?.signal).toBe(controller.signal);
  });

  it("works without a signal for callers that pass none (back-compat)", async () => {
    const fetchMock = stubFetch(
      browserLikeFetch(async () =>
        okSseResponse(
          sseBody(`event: done\ndata: ${JSON.stringify(DONE_CONVERSATION)}`),
        ),
      ),
    );

    const result = await sendMessageStream(INPUT);

    expect(result.id).toBe("c1");
    expect(fetchInitOf(fetchMock)?.signal).toBeUndefined();
  });

  it("rejects with AbortError when aborted mid-stream", async () => {
    const controller = new AbortController();
    const fetchMock = stubFetch(
      browserLikeFetch(async (_call, init) => {
        const signal = init?.signal;
        return {
          ok: true,
          status: 200,
          body: {
            getReader: () => ({
              read: () =>
                new Promise<never>((_resolve, reject) => {
                  if (signal?.aborted) {
                    reject(abortError());
                    return;
                  }
                  signal?.addEventListener(
                    "abort",
                    () => reject(abortError()),
                    { once: true },
                  );
                }),
            }),
          },
        } as unknown as Response;
      }),
    );
    const pending = sendMessageStream(INPUT, {}, controller.signal);
    const assertion = expect(pending).rejects.toMatchObject({
      name: "AbortError",
    });
    controller.abort();
    await assertion;
    expect(fetchInitOf(fetchMock)?.signal).toBe(controller.signal);
  });

  it("rejects with AbortError immediately when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchMock = stubFetch(
      browserLikeFetch(async () => okSseResponse("")),
    );

    await expect(
      sendMessageStream(INPUT, {}, controller.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchInitOf(fetchMock)?.signal).toBe(controller.signal);
  });

  it("passes the same signal to the retry fetch after a 401 refresh", async () => {
    const controller = new AbortController();
    mocks.refreshAccessToken.mockResolvedValue({
      token: "access-2",
      refreshToken: "refresh-2",
      expiresAt: Date.now() + 3_600_000,
      user: { id: "u1" },
    } as never);
    let call = 0;
    const fetchMock = stubFetch(
      browserLikeFetch(async () => {
        call += 1;
        return call === 1
          ? unauthorizedResponse()
          : okSseResponse(
              sseBody(
                `event: done\ndata: ${JSON.stringify(DONE_CONVERSATION)}`,
              ),
            );
      }),
    );

    const result = await sendMessageStream(INPUT, {}, controller.signal);

    expect(result.id).toBe("c1");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchInitOf(fetchMock, 0)?.signal).toBe(controller.signal);
    expect(fetchInitOf(fetchMock, 1)?.signal).toBe(controller.signal);
    const retryHeaders = fetchInitOf(fetchMock, 1)?.headers as
      | Record<string, string>
      | undefined;
    expect(retryHeaders?.Authorization).toBe("Bearer access-2");
  });

  it("still maps a stream ending without done to the incomplete-response error", async () => {
    stubFetch(browserLikeFetch(async () => okSseResponse("")));

    await expect(sendMessageStream(INPUT)).rejects.toMatchObject({
      name: "ChatError",
      code: "LLM_UNAVAILABLE",
      message: CHAT_INCOMPLETE_RESPONSE_MESSAGE,
    });
    await expect(sendMessageStream(INPUT)).rejects.toBeInstanceOf(ChatError);
  });
});
