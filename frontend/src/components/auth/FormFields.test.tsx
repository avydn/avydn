import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Field, TextInput } from "./FormFields";

// react-dom/server renders the real markup in the node test environment, so
// the aria wiring from #40/#206 is asserted on the actual DOM output (no
// jsdom, no browser AX tree).

function labelSpan(html: string) {
  const match = /<span id="([^"]+-label)"[^>]*>([^<]*)<\/span>/.exec(html);
  expect(match).not.toBeNull();
  return { id: match?.[1] ?? "", text: match?.[2] ?? "" };
}

function markupInsideLabel(html: string) {
  const labelEnd = html.indexOf("</label>");
  expect(labelEnd).toBeGreaterThanOrEqual(0);
  return html.slice(0, labelEnd);
}

describe("Field aria wiring (#40/#206)", () => {
  it("names the control by the label text only", () => {
    const html = renderToStaticMarkup(
      <Field label="ایمیل" hint="لینک تأیید به این نشانی می‌آید.">
        <TextInput name="email" />
      </Field>,
    );

    const label = labelSpan(html);
    expect(label.text).toBe("ایمیل");
    expect(html).toContain(`aria-labelledby="${label.id}"`);
  });

  it("marks the control invalid and exposes the error through aria-errormessage", () => {
    const html = renderToStaticMarkup(
      <Field label="ایمیل" error="ایمیل را وارد کنید.">
        <TextInput name="email" />
      </Field>,
    );

    const errorId = /id="([^"]+-error)"/.exec(html)?.[1];
    expect(errorId).toBeTruthy();
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain(`aria-errormessage="${errorId}"`);
    expect(html).not.toContain(`aria-describedby="${errorId}"`);
    expect(html).toContain("ایمیل را وارد کنید.");
  });

  it("renders the error outside the label so it cannot join the accessible name", () => {
    const html = renderToStaticMarkup(
      <Field label="ایمیل" error="ایمیل را وارد کنید.">
        <TextInput name="email" />
      </Field>,
    );

    expect(markupInsideLabel(html)).not.toContain("ایمیل را وارد کنید.");
    expect(html.slice(html.indexOf("</label>"))).toContain("ایمیل را وارد کنید.");
  });

  it("describes a control by its hint when there is no error", () => {
    const html = renderToStaticMarkup(
      <Field label="رمز عبور" hint="حداقل ۸ کاراکتر">
        <TextInput name="password" />
      </Field>,
    );

    const hintId = /id="([^"]+-hint)"/.exec(html)?.[1];
    expect(hintId).toBeTruthy();
    expect(html).toContain(`aria-describedby="${hintId}"`);
    expect(html).not.toContain("aria-invalid");
    expect(markupInsideLabel(html)).not.toContain("حداقل ۸ کاراکتر");
  });

  it("leaves a plain field labelled but without descriptions", () => {
    const markup = renderToStaticMarkup(
      <Field label="عنوان">
        <TextInput name="title" />
      </Field>,
    );

    const label = labelSpan(markup);
    expect(markup).toContain(`aria-labelledby="${label.id}"`);
    expect(markup).not.toContain("aria-invalid");
    expect(markup).not.toContain("aria-describedby");
  });

  it("keeps a pre-existing aria-describedby on the control", () => {
    const html = renderToStaticMarkup(
      <Field label="ایمیل" error="خطا">
        <TextInput name="email" aria-describedby="external-help" />
      </Field>,
    );

    expect(html).toContain('aria-describedby="external-help"');
  });
});
