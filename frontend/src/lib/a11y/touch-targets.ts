/**
 * Static touch-target scan (#189). The node test environment has no DOM
 * renderer, so instead of measuring `getBoundingClientRect` at 375/1440 we read
 * JSX opening tags and flag interactive ones whose effective height or width
 * is explicitly below 44px. The scan understands:
 *
 * - every explicit spacing size (`h-4`..`h-10`, `w-*`, `min-h-*`, `min-w-*`,
 *   `size-*`) and arbitrary values (`h-[24px]`, `w-[2rem]`, `size-[18px]`),
 * - very small padding (`p-1` and below) when no `min-h-11` is present,
 * - native checkbox/radio inputs, which are ~16px by default and are only
 *   acceptable when an ancestor interactive element (a `min-h-11` label)
 *   provides the 44px hit area.
 *
 * Decorative icon tiles (`<span className="h-10 w-10">`) and loading spinners
 * are not interactive and stay allowed, matching AGENTS.md rule #45.
 */
export type JsxTag = {
  /** Tag name as written, e.g. `button`, `motion.div`, `Link`. */
  name: string;
  /** Raw attribute source between the tag name and the closing `>`. */
  attrs: string;
  /** 1-based line of the opening `<`. */
  line: number;
  /** Enclosing opening tags, outermost first. */
  ancestors: JsxTag[];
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

/** `h-*`/`w-*`/`min-h-*`/`min-w-*` numeric spacing tokens; 11 == 44px. */
const NUMERIC_DIM = (dim: "h" | "w") =>
  new RegExp(`(?<![\\w-])(min-)?${dim}-(\\d+(?:\\.\\d+)?)(?![\\w.-])`, "g");
/** `size-*` sets both dimensions. */
const NUMERIC_SIZE = /(?<![\w-])size-(\d+(?:\.\d+)?)(?![\w.-])/g;
/** Arbitrary values, e.g. `h-[24px]`, `min-w-[2rem]`, `size-[18px]`. */
const ARBITRARY_DIM = (dim: "h" | "w") =>
  new RegExp(`(?<![\\w-])(min-)?(?:${dim}|size)-\\[([^\\]]+)\\]`, "g");
/** Uniform padding small enough that content cannot reach 44px on its own. */
const SMALL_PADDING = /(?<![\w-])p-(?:0|0\.5|1)(?![\w.-])/;
const MIN_H_44 = /(?<![\w-])min-h-(?:11|12|13|14|15|16|20|24|28|32|36|40|44|48|52|56|60|64|72|80|96)(?![\w.-])/;
const NATIVE_CHOICE = /\btype\s*=\s*["'](?:checkbox|radio)["']/;

/** Pixel length of a Tailwind arbitrary value, or null when not static. */
function lengthPx(raw: string): number | null {
  const match = raw.trim().match(/^(\d+(?:\.\d+)?)(px|rem|em)?$/);
  if (!match) return null;
  const value = Number.parseFloat(match[1]);
  const unit = match[2] ?? "px";
  return unit === "px" ? value : value * 16;
}

/** True when one dimension (after `min-` overrides) is explicitly < 44px. */
function dimensionSmall(attrs: string, dim: "h" | "w"): boolean {
  let minOverrides = false;
  let small = false;
  for (const match of attrs.matchAll(NUMERIC_DIM(dim))) {
    const px = Number.parseFloat(match[2]) * 4;
    if (match[1]) {
      if (px >= 44) minOverrides = true;
      else if (px >= 24) small = true;
    } else if (px < 44) {
      small = true;
    }
  }
  for (const match of attrs.matchAll(NUMERIC_SIZE)) {
    if (Number.parseFloat(match[1]) * 4 < 44) small = true;
  }
  for (const match of attrs.matchAll(ARBITRARY_DIM(dim))) {
    const px = lengthPx(match[2]);
    if (px === null) continue;
    if (match[1]) {
      if (px >= 44) minOverrides = true;
      else if (px >= 24) small = true;
    } else if (px < 44) {
      small = true;
    }
  }
  return small && !minOverrides;
}

/**
 * True when the tag's own utilities cannot guarantee a 44px target. Nested JSX
 * passed through props (`action={<button …>}`) is ignored: those classes belong
 * to the child, not this element.
 */
function hasSmallTarget(tag: JsxTag): boolean {
  const attrs = tag.attrs.split("<")[0];
  if (dimensionSmall(attrs, "h") || dimensionSmall(attrs, "w")) return true;
  const base = tag.name.split(".").pop();
  return base === "button" && SMALL_PADDING.test(attrs) && !MIN_H_44.test(attrs);
}

/**
 * Every JSX opening element in `source`, with brace/quote-aware attribute
 * scanning so `onClick={() => ...}` does not end the tag at its `>`, and a tag
 * stack so callers can tell whether an element sits inside a larger target.
 */
export function openingTags(source: string): JsxTag[] {
  const tags: JsxTag[] = [];
  const stack: JsxTag[] = [];
  let line = 1;

  const advanceLines = (from: number, to: number) => {
    for (let j = from; j < to; j++) if (source[j] === "\n") line++;
  };

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === "\n") {
      line++;
      continue;
    }
    if (ch !== "<") continue;

    if (source[i + 1] === "/") {
      let nameEnd = i + 2;
      while (nameEnd < source.length && /[\w.]/.test(source[nameEnd])) nameEnd++;
      const name = source.slice(i + 2, nameEnd);
      const match = stack.map((tag) => tag.name).lastIndexOf(name);
      if (match >= 0) stack.length = match;
      advanceLines(i, nameEnd);
      i = nameEnd - 1;
      continue;
    }

    if (!/[A-Za-z]/.test(source[i + 1] ?? "")) continue;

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

    const tag: JsxTag = {
      name,
      attrs: source.slice(nameEnd, cursor),
      line,
      ancestors: [...stack],
    };
    tags.push(tag);
    advanceLines(i, cursor);
    i = cursor;

    const selfClosing = source[cursor - 1] === "/";
    if (!selfClosing) stack.push(tag);
  }
  return tags;
}

export function isInteractive(tag: JsxTag): boolean {
  const base = tag.name.split(".").pop() ?? tag.name;
  if (INTERACTIVE_TAGS.has(base)) return true;
  return INTERACTIVE_ATTRS.some((pattern) => pattern.test(tag.attrs));
}

function isNativeChoice(tag: JsxTag): boolean {
  return tag.name.split(".").pop() === "input" && NATIVE_CHOICE.test(tag.attrs);
}

function hasAncestorTarget(tag: JsxTag): boolean {
  return tag.ancestors.some(
    (ancestor) => isInteractive(ancestor) && MIN_H_44.test(ancestor.attrs),
  );
}

/** Interactive opening tags that do not guarantee a 44px touch target. */
export function touchTargetViolations(source: string): JsxTag[] {
  return openingTags(source).filter((tag) => {
    if (!isInteractive(tag)) return false;
    const small = isNativeChoice(tag) || hasSmallTarget(tag);
    return small && !hasAncestorTarget(tag);
  });
}
