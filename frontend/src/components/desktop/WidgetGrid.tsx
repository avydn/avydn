import type { ReactNode } from "react";

/** Responsive 12-column desktop grid; widgets choose their own spans. */
export function WidgetGrid({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`grid gap-3 sm:grid-cols-2 xl:grid-cols-12 ${className}`}>
      {children}
    </div>
  );
}
