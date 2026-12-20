import { describe, expect, it } from "vitest";
import {
  archiveToggleLabel,
  renameKeyAction,
  renameToggleLabel,
} from "./conversation-actions";

describe("renameKeyAction (#209)", () => {
  it("saves on Enter", () => {
    expect(renameKeyAction("Enter")).toBe("save");
  });

  it("cancels on Escape", () => {
    expect(renameKeyAction("Escape")).toBe("cancel");
  });

  it("leaves every other key to the input", () => {
    expect(renameKeyAction("a")).toBeNull();
    expect(renameKeyAction("ArrowLeft")).toBeNull();
    expect(renameKeyAction(" ")).toBeNull();
  });
});

describe("conversation row labels (#209)", () => {
  it("turns the pencil into a save action while renaming", () => {
    expect(renameToggleLabel(false, "ریاضی")).toBe("تغییر نام ریاضی");
    expect(renameToggleLabel(true, "ریاضی")).toBe("ذخیرهٔ عنوان");
  });

  it("offers leaving the archive in the archive view", () => {
    expect(archiveToggleLabel(false, "ریاضی")).toBe("بایگانی ریاضی");
    expect(archiveToggleLabel(true, "ریاضی")).toBe("خروج از بایگانی ریاضی");
  });
});
