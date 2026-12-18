import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";

const baseProps = {
  title: "تأیید استرداد",
  description: "مبلغ ۱٬۲۹۰٬۰۰۰ تومان برگشت داده می‌شود و اشتراک لغو می‌شود.",
  confirmLabel: "تأیید و استرداد",
  onConfirm: vi.fn(),
  onCancel: vi.fn(),
};

// The node test environment has no DOM to click in, so the dialog contract is
// asserted on the markup it renders: closed renders nothing, open renders the
// consequence copy, and a busy request disables both buttons (#184).
describe("ConfirmDialog refund confirmation (#184)", () => {
  it("renders nothing while closed", () => {
    const html = renderToStaticMarkup(
      <ConfirmDialog open={false} {...baseProps} />,
    );
    expect(html).toBe("");
    expect(html).not.toContain('role="dialog"');
  });

  it("renders the consequence copy with enabled actions when open", () => {
    const html = renderToStaticMarkup(<ConfirmDialog open {...baseProps} />);

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain(baseProps.title);
    expect(html).toContain(baseProps.description);
    expect(html).toContain("انصراف");
    expect(html).toContain(baseProps.confirmLabel);
    const buttons = html.match(/<button[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(2);
    for (const button of buttons) expect(button).not.toContain('disabled=""');
  });

  it("disables both buttons while the confirmed request is running", () => {
    const html = renderToStaticMarkup(
      <ConfirmDialog open busy {...baseProps} confirmLabel="در حال انجام…" />,
    );

    const buttons = html.match(/<button[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(2);
    for (const button of buttons) expect(button).toContain('disabled=""');
    expect(html).toContain("در حال انجام…");
  });

  it("uses the danger tone for irreversible actions by default", () => {
    const html = renderToStaticMarkup(<ConfirmDialog open {...baseProps} />);
    expect(html).toContain("btn-danger");
  });
});
