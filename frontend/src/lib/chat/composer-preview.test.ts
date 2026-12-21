import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  releasePreviewUrl,
  replacePreviewUrl,
  type PreviewUrlSlot,
} from "./composer-preview";

let revokeObjectURL: ReturnType<typeof vi.fn>;
let slot: PreviewUrlSlot;

beforeEach(() => {
  revokeObjectURL = vi.fn();
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(
    revokeObjectURL as (url: string) => void,
  );
  slot = { current: null };
});

afterEach(() => {
  vi.restoreAllMocks();
});

function attach(url: string) {
  replacePreviewUrl(slot, url);
}

describe("chat composer preview URL lifecycle (#252)", () => {
  it("revokes exactly once when unmounting with an attached image", () => {
    attach("blob:preview-1");

    // The unmount cleanup is the only release.
    releasePreviewUrl(slot);

    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:preview-1");
    expect(slot.current).toBeNull();
  });

  it("revokes the previous URL once when the image is replaced", () => {
    attach("blob:preview-1");
    attach("blob:preview-2");

    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:preview-1");
    expect(slot.current).toBe("blob:preview-2");
  });

  it("revokes on remove/send and does not double revoke on later unmount", () => {
    attach("blob:preview-1");
    releasePreviewUrl(slot); // remove or send
    releasePreviewUrl(slot); // unmount cleanup afterwards

    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
  });

  it("does not revoke the same URL twice when it is reattached", () => {
    attach("blob:preview-1");
    attach("blob:preview-1");
    releasePreviewUrl(slot);

    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
  });

  it("does nothing on unmount when no image is attached", () => {
    releasePreviewUrl(slot);

    expect(revokeObjectURL).not.toHaveBeenCalled();
    expect(slot.current).toBeNull();
  });

  it("accepts an injected revoker (default is the global URL API)", () => {
    const revoke = vi.fn();
    const local = { current: "blob:local" };
    releasePreviewUrl(local, revoke);

    expect(revoke).toHaveBeenCalledWith("blob:local");
    expect(revokeObjectURL).not.toHaveBeenCalled();
  });
});
