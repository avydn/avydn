import type { Session, User } from "@/lib/auth/types";

const SESSION_KEY = "novis.auth.session";
const COOKIE_NAME = "novis_session";

type SessionListener = (session: Session | null) => void;

const listeners = new Set<SessionListener>();
let storageListenerBound = false;

function canUseDom() {
  return typeof window !== "undefined";
}

function notifySession(session: Session | null) {
  for (const listener of listeners) listener(session);
}

function bindStorageListener() {
  if (!canUseDom() || storageListenerBound) return;
  storageListenerBound = true;
  window.addEventListener("storage", (event) => {
    if (event.key !== SESSION_KEY) return;
    if (!event.newValue) {
      notifySession(null);
      return;
    }
    try {
      const session = JSON.parse(event.newValue) as Session;
      if (!session.token || !session.refreshToken) {
        notifySession(null);
        return;
      }
      notifySession(session);
    } catch {
      notifySession(null);
    }
  });
}

export function subscribeSession(listener: SessionListener): () => void {
  bindStorageListener();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function readSession(): Session | null {
  if (!canUseDom()) return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as Session;
    if (!session.token || !session.refreshToken) {
      clearSession();
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function writeSession(session: Session) {
  if (!canUseDom()) return;
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  const maxAge = Math.max(
    0,
    Math.floor((session.expiresAt - Date.now()) / 1000),
  );
  // Soft cookie for UX only — tokens live in localStorage for the SPA client.
  document.cookie = `${COOKIE_NAME}=1; path=/; max-age=${Math.max(maxAge, 60 * 60 * 24 * 7)}; SameSite=Lax`;
  notifySession(session);
}

export function clearSession() {
  if (!canUseDom()) return;
  localStorage.removeItem(SESSION_KEY);
  document.cookie = `${COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
  notifySession(null);
}

/** Re-read storage after API calls that may have rotated tokens, then patch user. */
export function patchSessionUser(user: User): Session | null {
  const current = readSession();
  if (!current) return null;
  const next: Session = { ...current, user };
  writeSession(next);
  return next;
}

export { COOKIE_NAME };
