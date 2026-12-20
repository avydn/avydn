export type RecoveryAction = {
  href: string;
  label: string;
  tone: "primary" | "secondary";
};

/**
 * Escape actions for the public root 404 and error boundary (#211).
 *
 * `/home` and `/exams` sit behind `AuthGuard requireAuth`, but these pages are
 * shown to guests too, so a guest must never be sent there. The primary
 * destination is always the public landing page; the secondary one becomes the
 * dashboard only once the session is known to be authenticated.
 */
export function recoveryActions(authenticated: boolean): RecoveryAction[] {
  return [
    { href: "/", label: "بازگشت به صفحهٔ اصلی", tone: "primary" },
    authenticated
      ? { href: "/home", label: "بازگشت به داشبورد", tone: "secondary" }
      : { href: "/login", label: "ورود به حساب", tone: "secondary" },
  ];
}
