import { describe, expect, it } from "vitest";
import { mergeOptimisticMessages } from "./optimistic-merge";
import type { DirectMessage } from "./types";

function message(id: string, content = id): DirectMessage {
  return {
    id,
    senderId: id.startsWith("pending-") ? "me" : "support",
    content,
    createdAt: "2026-12-19T10:00:00.000Z",
  };
}

describe("mergeOptimisticMessages (#191)", () => {
  it("returns the server snapshot untouched when nothing is pending", () => {
    const server = [message("m1"), message("m2")];
    expect(mergeOptimisticMessages(server, [message("m1")])).toEqual(server);
  });

  it("keeps a pending row that the server has not echoed yet", () => {
    const server = [message("m1")];
    const pending = message("pending-123", "در حال ارسال");

    expect(mergeOptimisticMessages(server, [...server, pending])).toEqual([
      ...server,
      pending,
    ]);
  });

  it("keeps pending rows in local order after their last server row", () => {
    const pendingA = message("pending-a");
    const pendingB = message("pending-b");
    const server = [message("m1"), message("m2")];

    expect(
      mergeOptimisticMessages(server, [message("m1"), pendingA, pendingB]),
    ).toEqual([message("m1"), pendingA, pendingB, message("m2")]);
  });

  it("keeps an in-flight row above replies that arrived while it was sending", () => {
    const pending = message("pending-1", "در حال ارسال");
    // The poll snapshot was taken before the send was saved and already
    // contains a newer support reply.
    const server = [message("m1"), message("m2")];

    expect(mergeOptimisticMessages(server, [message("m1"), pending])).toEqual([
      message("m1"),
      pending,
      message("m2"),
    ]);
  });

  it("falls back to the end when the pending row's anchor is gone", () => {
    const pending = message("pending-1");
    const server = [message("m2")];

    expect(mergeOptimisticMessages(server, [message("m1"), pending])).toEqual([
      message("m2"),
      pending,
    ]);
  });

  it("never duplicates a server row that is also in the current list", () => {
    const server = [message("m1"), message("m2")];
    expect(mergeOptimisticMessages(server, [message("m1"), message("m2")])).toEqual(
      server,
    );
  });

  it("does not resurrect a non-pending local row the server no longer returns", () => {
    const server = [message("m2")];
    expect(mergeOptimisticMessages(server, [message("m1"), message("m2")])).toEqual(
      server,
    );
  });
});
