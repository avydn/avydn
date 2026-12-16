import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Field, TextInput } from "./FormFields";

// react-dom/server renders the real markup in the node test environment, so
// the aria wiring from #40 is asserted on the actual DOM output (no jsdom).
describe("Field aria wiring (#40)", () => {
  it("marks the control invalid and points aria-describedby at its error", () => {
    const html = renderToStaticMarkup(
      <Field label="ایمیل" error="ایمیل را وارد کنید.">
        <TextInput name="email" />
      </Field>,
    );

    const errorId = /id="([^"]+-error)"/.exec(html)?.[1];
    expect(errorId).toBeTruthy();
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain(`aria-describedby="${errorId}"`);
    expect(html).toContain("ایمیل را وارد کنید.");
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
  });

  it("leaves a plain field untouched", () => {
    const html = renderToStaticMarkup(
      <Field label="عنوان">
        <TextInput name="title" />
      </Field>,
    );

    expect(html).not.toContain("aria-invalid");
    expect(html).not.toContain("aria-describedby");
  });

  it("keeps a pre-existing aria-describedby on the control", () => {
    const html = renderToStaticMarkup(
      <Field label="ایمیل" error="خطا">
        <TextInput name="email" aria-describedby="external-help" />
      </Field>,
    );

    const errorId = /id="([^"]+-error)"/.exec(html)?.[1];
    expect(html).toContain(`aria-describedby="external-help ${errorId}"`);
  });
});
