import { describe, expect, it, vi } from "vitest";
import {
  APPLY_RELOAD_FAILED_MESSAGE,
  APPLY_SAVE_FAILED_MESSAGE,
  APPLY_TASKS_FAILED_MESSAGE,
  applyErrorMessage,
  runApplyFlow,
  type ApplyFlowOptions,
} from "./apply-flow";
import { PlannerError, type StudyPlan } from "./types";

const PLAN: StudyPlan = {
  id: "plan-1",
  title: "برنامه هفته",
  weekStart: "2026-12-13",
  status: "active",
  origin: "manual",
  rationale: null,
  modelMeta: null,
  items: [],
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup(overrides: Partial<ApplyFlowOptions> = {}) {
  const applyingRef = { current: false };
  const options: ApplyFlowOptions = {
    applyingRef,
    saveDraft: vi.fn().mockResolvedValue(undefined),
    applyPlan: vi.fn().mockResolvedValue(PLAN),
    reload: vi.fn().mockResolvedValue(undefined),
    onStart: vi.fn(),
    onApplied: vi.fn(),
    onError: vi.fn(),
    onSettled: vi.fn(),
    ...overrides,
  };
  return { applyingRef, options };
}

describe("runApplyFlow (#46)", () => {
  it("double-invoke while the first run is in flight applies only once", async () => {
    const pending = deferred<StudyPlan>();
    const { applyingRef, options } = setup({
      applyPlan: vi.fn().mockReturnValue(pending.promise),
    });

    const first = runApplyFlow(options);
    // Second invocation before the first settles, as a repeated Enter would.
    const secondResult = await runApplyFlow(options);

    expect(secondResult).toBe(false);
    expect(applyingRef.current).toBe(true);
    expect(options.saveDraft).toHaveBeenCalledTimes(1);
    expect(options.applyPlan).toHaveBeenCalledTimes(1);
    expect(options.onStart).toHaveBeenCalledTimes(1);

    pending.resolve(PLAN);
    await expect(first).resolves.toBe(true);
    expect(applyingRef.current).toBe(false);
    expect(options.onSettled).toHaveBeenCalledTimes(1);
  });

  it("releases the guard after settling so a later run is allowed again", async () => {
    const { applyingRef, options } = setup();

    await expect(runApplyFlow(options)).resolves.toBe(true);
    await expect(runApplyFlow(options)).resolves.toBe(true);

    expect(applyingRef.current).toBe(false);
    expect(options.applyPlan).toHaveBeenCalledTimes(2);
  });

  it("runs save → apply → onApplied → reload in order on success", async () => {
    const calls: string[] = [];
    const { options } = setup({
      saveDraft: vi.fn(async () => {
        calls.push("save");
      }),
      applyPlan: vi.fn(async () => {
        calls.push("apply");
        return PLAN;
      }),
      reload: vi.fn(async () => {
        calls.push("reload");
      }),
      onApplied: vi.fn(() => {
        calls.push("applied");
      }),
    });

    await expect(runApplyFlow(options)).resolves.toBe(true);

    expect(calls).toEqual(["save", "apply", "applied", "reload"]);
    expect(options.onError).not.toHaveBeenCalled();
  });

  it("reports the save stage and never applies when saving the draft fails", async () => {
    const { applyingRef, options } = setup({
      saveDraft: vi.fn().mockRejectedValue(new Error("network down")),
    });

    await expect(runApplyFlow(options)).resolves.toBe(true);

    expect(options.onError).toHaveBeenCalledWith(APPLY_SAVE_FAILED_MESSAGE);
    expect(options.applyPlan).not.toHaveBeenCalled();
    expect(options.reload).not.toHaveBeenCalled();
    expect(applyingRef.current).toBe(false);
    expect(options.onSettled).toHaveBeenCalledTimes(1);
  });

  it("reports the apply stage when building the tasks fails after a successful save", async () => {
    const { applyingRef, options } = setup({
      applyPlan: vi.fn().mockRejectedValue(new Error("server down")),
    });

    await expect(runApplyFlow(options)).resolves.toBe(true);

    expect(options.saveDraft).toHaveBeenCalledTimes(1);
    expect(options.onError).toHaveBeenCalledWith(APPLY_TASKS_FAILED_MESSAGE);
    expect(options.onApplied).not.toHaveBeenCalled();
    expect(options.reload).not.toHaveBeenCalled();
    expect(applyingRef.current).toBe(false);
  });

  it("reports the reload stage but keeps the applied result on a reload failure", async () => {
    const { options } = setup({
      reload: vi.fn().mockRejectedValue(new Error("list down")),
    });

    await expect(runApplyFlow(options)).resolves.toBe(true);

    expect(options.onApplied).toHaveBeenCalledWith(PLAN);
    expect(options.onError).toHaveBeenCalledWith(APPLY_RELOAD_FAILED_MESSAGE);
  });

  it("clears the guard when a callback throws, so a retry is still possible", async () => {
    const { applyingRef, options } = setup({
      onApplied: vi.fn(() => {
        throw new Error("render boom");
      }),
    });

    await expect(runApplyFlow(options)).rejects.toThrow("render boom");

    expect(applyingRef.current).toBe(false);
    expect(options.onSettled).toHaveBeenCalledTimes(1);
  });
});

describe("applyErrorMessage (#46)", () => {
  it("uses a stage-specific Persian fallback for unknown errors", () => {
    expect(applyErrorMessage("save", new Error("x"))).toBe(
      APPLY_SAVE_FAILED_MESSAGE,
    );
    expect(applyErrorMessage("apply", "boom")).toBe(
      APPLY_TASKS_FAILED_MESSAGE,
    );
    expect(applyErrorMessage("reload", null)).toBe(
      APPLY_RELOAD_FAILED_MESSAGE,
    );
  });

  it("prefers the backend PlannerError message over the fallback", () => {
    expect(
      applyErrorMessage("save", new PlannerError("LIMIT", "سقف برنامه پر است.")),
    ).toBe("سقف برنامه پر است.");
  });
});
