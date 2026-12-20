"use client";

import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import { recoveryActions } from "@/lib/auth/recovery-actions";

/**
 * Link set shared by the root 404 and error boundary (#211). Rendered as a
 * fragment so the caller owns the layout of the surrounding action row.
 */
export function RecoveryActions() {
  const { status } = useAuth();
  const actions = recoveryActions(status === "authenticated");

  return (
    <>
      {actions.map((action) => (
        <Link
          key={action.href}
          href={action.href}
          className={action.tone === "primary" ? "btn-primary" : "btn-secondary"}
        >
          {action.label}
        </Link>
      ))}
    </>
  );
}
