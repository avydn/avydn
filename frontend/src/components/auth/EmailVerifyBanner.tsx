"use client";

import { useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { AuthError } from "@/lib/auth/types";

export function EmailVerifyBanner() {
  const { user, resendVerification } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!user || user.emailVerified !== false) return null;

  async function onResend() {
    setBusy(true);
    setMessage(null);
    try {
      await resendVerification();
      setMessage("لینک تأیید دوباره ارسال شد.");
    } catch (error) {
      setMessage(error instanceof AuthError ? error.message : "ارسال ناموفق بود. دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border-b border-amber-200/80 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="leading-7">
          ایمیل حساب هنوز تأیید نشده. تا تأیید، پلن رایگان در دسترس است و خرید اشتراک ممکن نیست.
          {message ? <span className="ms-2 font-semibold">{message}</span> : null}
        </p>
        <button
          type="button"
          className="btn-secondary btn-compact shrink-0"
          disabled={busy}
          onClick={() => void onResend()}
        >
          {busy ? "ارسال…" : "ارسال دوبارهٔ لینک"}
        </button>
      </div>
    </div>
  );
}
