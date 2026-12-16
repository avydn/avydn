"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { confirmPasswordResetApi } from "@/lib/api/auth";
import { AuthError } from "@/lib/auth/types";
import { Field, FormError, FormSuccess, SubmitButton, TextInput } from "./FormFields";

export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    token ? null : "پیوند بازیابی ناقص است. دوباره از صفحهٔ فراموشی رمز درخواست کنید.",
  );
  const [success, setSuccess] = useState<string | null>(null);

  const passwordError = attempted
    ? !password
      ? "رمز جدید را وارد کنید."
      : password.length < 8
        ? "رمز جدید باید حداقل ۸ کاراکتر باشد."
        : undefined
    : undefined;
  const confirmError = attempted
    ? !confirm
      ? "تکرار رمز را وارد کنید."
      : confirm !== password
        ? "تکرار رمز با رمز جدید یکی نیست."
        : undefined
    : undefined;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setAttempted(true);
    if (!token) {
      setError("پیوند بازیابی ناقص است.");
      return;
    }
    if (password.length < 8 || confirm !== password) return;
    setLoading(true);
    try {
      await confirmPasswordResetApi(token, password);
      setSuccess("رمز عوض شد. حالا می‌توانید وارد شوید.");
      window.setTimeout(() => router.replace("/login"), 1200);
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "تغییر رمز ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <FormSuccess message={success} />

      <Field label="رمز جدید" error={passwordError} hint="حداقل ۸ کاراکتر">
        <TextInput
          type="password"
          name="password"
          autoComplete="new-password"
          dir="ltr"
          className="text-left"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          minLength={8}
          required
        />
      </Field>

      <Field label="تکرار رمز جدید" error={confirmError}>
        <TextInput
          type="password"
          name="confirm"
          autoComplete="new-password"
          dir="ltr"
          className="text-left"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          minLength={8}
          required
        />
      </Field>

      <SubmitButton loading={loading} disabled={!token}>
        ذخیره رمز جدید
      </SubmitButton>

      <p className="text-center text-sm text-muted-fg">
        پیوند منقضی شده؟{" "}
        <Link href="/forgot-password" className="font-semibold text-primary-deep hover:underline">
          درخواست دوباره
        </Link>
      </p>
    </form>
  );
}
