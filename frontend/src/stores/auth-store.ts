"use client";

import { create } from "zustand";
import {
  loginApi,
  logoutApi,
  registerApi,
  requestPasswordResetApi,
  resendVerificationApi,
} from "@/lib/api/auth";
import { refreshAccessToken } from "@/lib/api/client";
import { fetchMyProfile, updateMyProfile } from "@/lib/api/profile";
import {
  clearSession,
  patchSessionUser,
  readSession,
} from "@/lib/auth/storage";
import type {
  AuthCredentials,
  RegisterInput,
  Session,
  UpdateProfileInput,
  User,
} from "@/lib/auth/types";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

type AuthStore = {
  status: AuthStatus;
  session: Session | null;
  user: User | null;
  bootstrap: () => Promise<void>;
  login: (input: AuthCredentials) => Promise<Session>;
  register: (input: RegisterInput) => Promise<Session>;
  logout: () => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<Session>;
  refresh: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ ok: true }>;
  resendVerification: () => Promise<{ ok: true }>;
};

function setSessionState(
  set: (partial: Partial<AuthStore>) => void,
  session: Session | null,
) {
  set({
    session,
    user: session?.user ?? null,
    status: session ? "authenticated" : "unauthenticated",
  });
}

export const useAuthStore = create<AuthStore>((set, get) => ({
  status: "loading",
  session: null,
  user: null,

  bootstrap: async () => {
    const stored = readSession();
    if (!stored) {
      setSessionState(set, null);
      return;
    }

    set({ session: stored, user: stored.user, status: "loading" });

    try {
      const user = await fetchMyProfile();
      const next = patchSessionUser(user);
      if (!next) {
        setSessionState(set, null);
        return;
      }
      setSessionState(set, next);
    } catch {
      const refreshed = await refreshAccessToken();
      if (!refreshed && !readSession()) {
        clearSession();
        setSessionState(set, null);
        return;
      }
      try {
        const user = await fetchMyProfile();
        const next = patchSessionUser(user) ?? readSession();
        if (!next) {
          clearSession();
          setSessionState(set, null);
          return;
        }
        setSessionState(set, next);
      } catch {
        clearSession();
        setSessionState(set, null);
      }
    }
  },

  login: async (input) => {
    const session = await loginApi(input);
    setSessionState(set, session);
    return session;
  },

  register: async (input) => {
    const session = await registerApi(input);
    setSessionState(set, session);
    return session;
  },

  logout: async () => {
    // #42: only drop the local session after the server revoked it, so a
    // failed logout can be reported (and retried) instead of silently
    // leaving the user on a page with an unexplained invalid session.
    await logoutApi();
    clearSession();
    setSessionState(set, null);
  },

  updateProfile: async (input) => {
    const session = await updateMyProfile(input);
    setSessionState(set, session);
    return session;
  },

  refresh: async () => {
    await get().bootstrap();
  },

  requestPasswordReset: async (email) => requestPasswordResetApi(email),

  resendVerification: async () => {
    const result = await resendVerificationApi();
    await get().bootstrap();
    return result;
  },
}));
