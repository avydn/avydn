"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { verifyEmailApi } from "@/lib/api/auth";
import { useAuth } from "@/contexts/auth-context";
import { AuthError } from "@/lib/auth/types";
import { FormError, FormSuccess } from "./FormFields";

export function VerifyEmailForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";
  const { status, refresh, resendVerification } = useAuth();
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [resendBusy, setResendBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void (async () => {
      try {
        await verifyEmailApi(token);
        if (cancelled) return;
        setSuccess("ایمیل تأیید شد. از حالا می‌توانید اشتراک بخرید.");
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof AuthError ? err.message : "تأیید ایمیل ناموفق بود. دوباره تلاش کنید.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!success || status !== "authenticated") return;
    void refresh();
  }, [success, status, refresh]);

  async function onResend() {
    setError(null);
    setResendBusy(true);
    try {
      await resendVerification();
      setSuccess("اگر حساب تأیید نشده باشد، لینک جدید ارسال شد.");
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "ارسال مجدد ناموفق بود. دوباره تلاش کنید.");
    } finally {
      setResendBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <FormError message={error} />
      <FormSuccess message={success} />
      {loading ? <p className="text-sm text-muted-fg">در حال تأیید ایمیل…</p> : null}

      {!token && !success ? (
        <p className="text-sm leading-7 text-muted-fg">
          پیوند تأیید را از ایمیل باز کنید. اگر نامه نرسیده و وارد حساب هستید، ارسال مجدد را بزنید.
        </p>
      ) : null}

      {status === "authenticated" && !success ? (
        <button
          type="button"
          className="btn-secondary w-full"
          disabled={resendBusy}
          onClick={() => void onResend()}
        >
          {resendBusy ? "لطفاً صبر کنید…" : "ارسال دوبارهٔ لینک تأیید"}
        </button>
      ) : null}

      <p className="text-center text-sm text-muted-fg">
        <Link href="/login" className="font-semibold text-primary-deep hover:underline">
          ورود
        </Link>
      </p>
    </div>
  );
}
