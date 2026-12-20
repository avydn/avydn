import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ConversationRenameForm } from "./ConversationRenameForm";

function renderForm() {
  return renderToStaticMarkup(
    <ConversationRenameForm
      label="عنوان جدید گفتگو"
      value="عنوان فعلی"
      onChange={vi.fn()}
      onSave={vi.fn()}
      onCancel={vi.fn()}
      className="row"
      inputClassName="input"
      actionsClassName="actions"
      saveClassName="save"
      cancelClassName="cancel"
    />,
  );
}

describe("ConversationRenameForm (#209)", () => {
  it("renders the input with explicit save and cancel actions", () => {
    const html = renderForm();

    expect(html).toContain("<form");
    expect(html).toContain('aria-label="عنوان جدید گفتگو"');
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>ذخیره/);
    expect(html).toMatch(/<button[^>]*type="button"[^>]*>انصراف/);
  });

  it("never nests the input or another button inside a button", () => {
    const html = renderForm();

    expect(html).not.toMatch(/<button[^>]*>(?:(?!<\/button>)[\s\S])*<input/);
    expect(html).not.toMatch(/<button[^>]*>(?:(?!<\/button>)[\s\S])*<button/);
  });
});
