"use client";

import { useEffect, type ReactNode } from "react";
import { useShallow } from "zustand/react/shallow";
import { subscribeSession } from "@/lib/auth/storage";
import { useAuthStore } from "@/stores/auth-store";

export function AuthProvider({ children }: { children: ReactNode }) {
  const bootstrap = useAuthStore((s) => s.bootstrap);

  useEffect(() => {
    void bootstrap();
    return subscribeSession((session) => {
      useAuthStore.setState({
        session,
        user: session?.user ?? null,
        status: session ? "authenticated" : "unauthenticated",
      });
    });
  }, [bootstrap]);

  return <>{children}</>;
}

export function useAuth() {
  return useAuthStore(
    useShallow((s) => ({
      status: s.status,
      user: s.user,
      session: s.session,
      login: s.login,
      register: s.register,
      logout: s.logout,
      updateProfile: s.updateProfile,
      refresh: s.refresh,
      requestPasswordReset: s.requestPasswordReset,
      resendVerification: s.resendVerification,
    })),
  );
}
