import { describe, expect, it } from "vitest";
import { buildPracticeChatHref } from "./practice-link";

function paramsOf(href: string): URLSearchParams {
  return new URLSearchParams(href.split("?")[1] ?? "");
}

describe("buildPracticeChatHref", () => {
  it("forwards the exam subject when the weak topic is math", () => {
    const href = buildPracticeChatHref({ topic: "معادلات", subject: "math" });
    const params = paramsOf(href);

    expect(href.startsWith("/chat?")).toBe(true);
    expect(params.get("subject")).toBe("math");
    expect(params.get("topic")).toBe("معادلات");
    expect(params.get("prompt")).toBe("تمرینی درباره معادلات به من بده.");
  });

  it("does not force math for a physics weak topic", () => {
    const params = paramsOf(
      buildPracticeChatHref({ topic: "نیرو", subject: "physics" }),
    );

    expect(params.get("subject")).toBe("physics");
    expect(params.get("subject")).not.toBe("math");
    expect(params.get("prompt")).toBe("تمرینی درباره نیرو به من بده.");
  });

  it("omits subject when the result has none so chat picks the default", () => {
    const params = paramsOf(buildPracticeChatHref({ topic: "شعر" }));

    expect(params.has("subject")).toBe(false);
    expect(params.get("topic")).toBe("شعر");
    expect(params.get("prompt")).toBe("تمرینی درباره شعر به من بده.");
  });

  it("treats a blank subject as absent", () => {
    const params = paramsOf(
      buildPracticeChatHref({ topic: "هندسه", subject: "  " }),
    );

    expect(params.has("subject")).toBe(false);
  });
});
