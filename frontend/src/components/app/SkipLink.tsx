/** Target id for the app shell's main landmark (#41). */
export const MAIN_CONTENT_ID = "main-content";

/**
 * First focusable element on every AppShell page (#41): keyboard and
 * screen-reader users jump straight past the ~10 sidebar links into <main>.
 * Visually hidden until focused; the focus style mirrors `.btn-primary`.
 */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-3 focus:inline-flex focus:min-h-12 focus:items-center focus:justify-center focus:rounded-2xl focus:bg-primary-strong focus:px-5 focus:py-2 focus:text-sm focus:font-bold focus:text-on-primary focus:shadow-[0_10px_28px_rgba(13,148,136,0.35)]"
    >
      پرش به محتوای اصلی
    </a>
  );
}
