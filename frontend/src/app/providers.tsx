"use client";

import { AuthProvider } from "@/contexts/auth-context";
import { ThemeProvider } from "@/contexts/theme-context";
import { installGlobalErrorReporting } from "@/lib/error-report";
import { useEffect, type ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  // Browser-global errors (incl. unhandled rejections) → scrubbed
  // Sentry envelope when NEXT_PUBLIC_SENTRY_DSN is set (#29).
  useEffect(() => installGlobalErrorReporting(), []);
  return (
    <ThemeProvider>
      <AuthProvider>{children}</AuthProvider>
    </ThemeProvider>
  );
}
