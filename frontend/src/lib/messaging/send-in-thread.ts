import { sendFirstMessage } from "./first-send";
import type { DirectMessage } from "./types";

type OpenedThread = { thread: { id: string } };

export type SendInThreadInput = {
  /** Selected conversation, or null when the composer has no thread yet. */
  activeId: string | null;
  content: string;
  openThread: () => Promise<OpenedThread>;
  send: (threadId: string, content: string) => Promise<DirectMessage>;
};

/**
 * Sends `content` into the selected thread (#116/#190).
 *
 * With no thread selected the support thread is opened first and the same
 * content is sent into it, so a send from the empty inbox never posts into a
 * missing conversation. Kept over injected callbacks so the branch is
 * unit-testable without a DOM.
 */
export async function sendInThread({
  activeId,
  content,
  openThread,
  send,
}: SendInThreadInput): Promise<{ threadId: string; message: DirectMessage }> {
  if (activeId) {
    return { threadId: activeId, message: await send(activeId, content) };
  }
  return sendFirstMessage({ content, openThread, send });
}
