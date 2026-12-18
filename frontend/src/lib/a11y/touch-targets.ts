/**
 * Static touch-target scan (#189). The node test environment has no DOM
 * renderer, so instead of measuring `getBoundingClientRect` we read JSX
 * opening tags and flag interactive ones that keep a sub-44px sizing class
 * (`h-8`/`h-9`/`h-10` and the `min-`/`w-` variants). Decorative icon tiles
 * (`<span className="h-10 w-10">`) and loading spinners are not interactive
 * elements and stay allowed, matching AGENTS.md rule #45.
 */
export type JsxTag = {
  /** Tag name as written, e.g. `button`, `motion.div`, `Link`. */
  name: string;
  /** Raw attribute source between the tag name and the closing `>`. */
  attrs: string;
  /** 1-based line of the opening `<`. */
  line: number;
};

const INTERACTIVE_TAGS = new Set([
  "a",
  "button",
  "input",
  "label",
  "Link",
  "select",
  "summary",
  "textarea",
]);

const INTERACTIVE_ATTRS = [
  /\bonClick\s*=/,
  /\bhref\s*=/,
  /\brole\s*=\s*["'](?:button|checkbox|link|menuitem|switch|tab)["']/,
  /\bcursor-pointer\b/,
];

/** Sub-44px sizing utilities: 2rem, 2.25rem and 2.5rem. */
const SMALL_TARGET_CLASS = /(?<![\w-])(?:min-)?[hw]-(?:8|9|10)(?![\w-])/;

/**
 * Every JSX opening element in `source`, with brace/quote-aware attribute
 * scanning so `onClick={() => ...}` does not end the tag at its `>`.
 */
export function openingTags(source: string): JsxTag[] {
  const tags: JsxTag[] = [];
  let line = 1;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === "\n") {
      line++;
      continue;
    }
    if (ch !== "<" || !/[A-Za-z]/.test(source[i + 1] ?? "")) continue;

    let nameEnd = i + 2;
    while (nameEnd < source.length && /[\w.]/.test(source[nameEnd])) nameEnd++;
    const name = source.slice(i + 1, nameEnd);

    let depth = 0;
    let quote: string | null = null;
    let cursor = nameEnd;
    for (; cursor < source.length; cursor++) {
      const c = source[cursor];
      if (quote) {
        if (c === "\\") {
          cursor++;
          continue;
        }
        if (c === quote) quote = null;
        continue;
      }
      if (c === '"' || c === "'" || c === "`") {
        quote = c;
        continue;
      }
      if (c === "{") {
        depth++;
        continue;
      }
      if (c === "}") {
        depth = Math.max(0, depth - 1);
        continue;
      }
      if (c === ">" && depth === 0) break;
    }

    tags.push({ name, attrs: source.slice(nameEnd, cursor), line });
    for (let j = i; j < cursor; j++) if (source[j] === "\n") line++;
    i = cursor;
  }
  return tags;
}

export function isInteractive(tag: JsxTag): boolean {
  const base = tag.name.split(".").pop() ?? tag.name;
  if (INTERACTIVE_TAGS.has(base)) return true;
  return INTERACTIVE_ATTRS.some((pattern) => pattern.test(tag.attrs));
}

/** Interactive opening tags that still use a sizing class below 44px. */
export function touchTargetViolations(source: string): JsxTag[] {
  return openingTags(source).filter(
    (tag) => isInteractive(tag) && SMALL_TARGET_CLASS.test(tag.attrs),
  );
}
