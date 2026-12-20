import { beforeEach, describe, expect, it, vi } from "vitest";

// Isolate the knowledge API from axios: only the payloads handed to `post`
// matter here, and the session reader just has to return a token.
const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  get: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("@/lib/api/client", () => ({
  api: { post: mocks.post, get: mocks.get, delete: mocks.delete },
  getApiErrorCode: () => undefined,
  getApiErrorMessage: () => undefined,
}));

vi.mock("@/lib/auth/storage", () => ({
  readSession: () => ({ token: "access-1" }),
}));

import {
  createTextDocument,
  searchKnowledge,
  uploadKnowledgeFile,
} from "./knowledge";
import {
  buildFileUploadMeta,
  buildSearchInput,
  buildTextDocumentInput,
} from "@/lib/knowledge/request-params";

describe("knowledge API grade parameters (#214)", () => {
  beforeEach(() => {
    mocks.post.mockReset();
    mocks.post.mockResolvedValue({ data: {} });
  });

  it("passes the upload form grade to the text document API", async () => {
    await createTextDocument(
      buildTextDocumentInput({
        title: "سند",
        subject: "math",
        grade: "9",
        content: "متن",
      }),
    );

    expect(mocks.post).toHaveBeenCalledWith("/knowledge/documents/text", {
      title: "سند",
      subject: "math",
      content: "متن",
      grade: 9,
    });
  });

  it("passes the upload form grade to the file upload API", async () => {
    const file = new File(["x"], "doc.txt", { type: "text/plain" });

    await uploadKnowledgeFile(
      file,
      buildFileUploadMeta({ title: "سند", subject: "math", grade: "7" }),
    );

    const [url, body] = mocks.post.mock.calls[0] as [string, FormData];
    expect(url).toBe("/knowledge/documents");
    expect(body.get("title")).toBe("سند");
    expect(body.get("grade")).toBe("7");
  });

  it("passes the search panel grade to the search API", async () => {
    await searchKnowledge(
      buildSearchInput({ query: "مشتق", subject: "math", grade: "11" }),
    );

    expect(mocks.post).toHaveBeenCalledWith("/knowledge/search", {
      query: "مشتق",
      subject: "math",
      grade: 11,
    });
  });

  it("does not leak the upload grade into the search request", async () => {
    const documentInput = buildTextDocumentInput({
      title: "سند",
      subject: "math",
      grade: "9",
      content: "متن",
    });
    const searchInput = buildSearchInput({
      query: "مشتق",
      subject: "",
      grade: "",
    });

    await searchKnowledge(searchInput);

    expect(documentInput.grade).toBe(9);
    expect(searchInput).not.toHaveProperty("grade");
    expect(mocks.post).toHaveBeenCalledWith("/knowledge/search", {
      query: "مشتق",
    });
  });

  it("omits the grade when the search filter is empty", async () => {
    await searchKnowledge(
      buildSearchInput({ query: "مشتق", subject: "", grade: "" }),
    );

    expect(mocks.post).toHaveBeenCalledWith("/knowledge/search", {
      query: "مشتق",
    });
  });
});
