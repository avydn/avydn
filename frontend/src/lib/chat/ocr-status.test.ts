import { describe, expect, it, vi } from "vitest";
import { OCR_STATUS_LABELS, ocrStatusLabel, pollOcrStatus } from "./ocr-status";
import type { OcrStatus, OcrStatusView } from "./types";

function view(status: OcrStatus): OcrStatusView {
  return {
    attachmentId: "a1",
    conversationId: "c1",
    status,
    attempts: 0,
    errorCode: null,
    jobId: "a1",
    startedAt: null,
    finishedAt: null,
    createdAt: "2026-12-16T10:00:00.000Z",
  };
}

const noSleep = async () => undefined;

describe("OCR_STATUS_LABELS", () => {
  it("labels every OCR status in Persian", () => {
    const statuses: OcrStatus[] = ["pending", "processing", "ok", "failed"];
    for (const status of statuses) {
      expect(OCR_STATUS_LABELS[status]).toBeTruthy();
      expect(OCR_STATUS_LABELS[status]).not.toBe(status);
      expect(ocrStatusLabel(status)).toBe(OCR_STATUS_LABELS[status]);
    }
    expect(Object.keys(OCR_STATUS_LABELS)).toHaveLength(statuses.length);
  });
});

describe("pollOcrStatus", () => {
  it("returns as soon as the job settles ok", async () => {
    const fetchStatus = vi
      .fn<() => Promise<OcrStatusView>>()
      .mockResolvedValueOnce(view("pending"))
      .mockResolvedValueOnce(view("processing"))
      .mockResolvedValueOnce(view("ok"));
    const result = await pollOcrStatus(fetchStatus, { sleep: noSleep });
    expect(result?.status).toBe("ok");
    expect(fetchStatus).toHaveBeenCalledTimes(3);
  });

  it("returns failed without consuming the whole budget", async () => {
    const fetchStatus = vi
      .fn<() => Promise<OcrStatusView>>()
      .mockResolvedValue(view("failed"));
    const result = await pollOcrStatus(fetchStatus, { sleep: noSleep });
    expect(result?.status).toBe("failed");
    expect(fetchStatus).toHaveBeenCalledTimes(1);
  });

  it("stops after maxAttempts and returns the last seen status", async () => {
    const fetchStatus = vi
      .fn<() => Promise<OcrStatusView>>()
      .mockResolvedValue(view("processing"));
    const result = await pollOcrStatus(fetchStatus, {
      maxAttempts: 3,
      sleep: noSleep,
    });
    expect(result?.status).toBe("processing");
    expect(fetchStatus).toHaveBeenCalledTimes(3);
  });

  it("does not fetch at all when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchStatus = vi
      .fn<() => Promise<OcrStatusView>>()
      .mockResolvedValue(view("pending"));
    const result = await pollOcrStatus(fetchStatus, {
      sleep: noSleep,
      signal: controller.signal,
    });
    expect(result).toBeNull();
    expect(fetchStatus).not.toHaveBeenCalled();
  });

  it("stops polling when aborted during the delay between fetches", async () => {
    const controller = new AbortController();
    const fetchStatus = vi
      .fn<() => Promise<OcrStatusView>>()
      .mockResolvedValue(view("processing"));
    const result = await pollOcrStatus(fetchStatus, {
      sleep: async () => {
        controller.abort();
      },
      signal: controller.signal,
    });
    expect(result?.status).toBe("processing");
    expect(fetchStatus).toHaveBeenCalledTimes(1);
  });

  it("returns the last seen status when a fetch fails", async () => {
    const fetchStatus = vi
      .fn<() => Promise<OcrStatusView>>()
      .mockResolvedValueOnce(view("pending"))
      .mockRejectedValueOnce(new Error("network down"));
    const result = await pollOcrStatus(fetchStatus, { sleep: noSleep });
    expect(result?.status).toBe("pending");
  });
});
