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

  it("keeps every pending row in local order after the server rows", () => {
    const pendingA = message("pending-a");
    const pendingB = message("pending-b");
    const server = [message("m1"), message("m2")];

    expect(
      mergeOptimisticMessages(server, [message("m1"), pendingA, pendingB]),
    ).toEqual([...server, pendingA, pendingB]);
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
