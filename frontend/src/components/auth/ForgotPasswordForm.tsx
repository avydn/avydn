"use client";

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { forgotPasswordFieldErrors, hasFieldErrors } from "@/lib/forms/validation";
import { AuthError } from "@/lib/auth/types";
import {
  Field,
  FormError,
  FormSuccess,
  SubmitButton,
  TextInput,
} from "./FormFields";

export function ForgotPasswordForm() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const fieldErrors = forgotPasswordFieldErrors({ email });
  const visibleErrors = attempted ? fieldErrors : {};

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setAttempted(true);
    if (hasFieldErrors(fieldErrors)) return;
    setLoading(true);
    try {
      await requestPasswordReset(email);
      setSuccess(
        "اگر حسابی با این ایمیل وجود داشته باشد، لینک بازیابی ارسال می‌شود.",
      );
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "درخواست ناموفق بود. دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <FormSuccess message={success} />

      <Field label="ایمیل حساب" error={visibleErrors.email}>
        <TextInput
          type="email"
          name="email"
          autoComplete="email"
          dir="ltr"
          className="text-left"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </Field>

      <SubmitButton loading={loading}>ارسال لینک بازیابی</SubmitButton>

      <p className="text-center text-sm text-muted-fg">
        رمز را به یاد آوردید؟{" "}
        <Link href="/login" className="font-semibold text-primary-deep hover:underline">
          ورود
        </Link>
      </p>
    </form>
  );
}
