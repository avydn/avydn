import type { DirectMessage } from "./types";

type OpenedThread = { thread: { id: string } };

export type FirstSendInput = {
  content: string;
  /** Opens (or reuses) the support thread; resolving with its id. */
  openThread: () => Promise<OpenedThread>;
  send: (threadId: string, content: string) => Promise<DirectMessage>;
};

/**
 * Sends the first message of an empty inbox (#116).
 *
 * A message can only be posted into an existing thread, and creating the
 * support thread is what the empty inbox is missing, so the thread is opened
 * first and the same content is then sent into it. Kept over injected
 * callbacks so the open -> send ordering is unit-testable without a DOM.
 */
export async function sendFirstMessage({
  content,
  openThread,
  send,
}: FirstSendInput): Promise<{ threadId: string; message: DirectMessage }> {
  const { thread } = await openThread();
  const message = await send(thread.id, content);
  return { threadId: thread.id, message };
}
