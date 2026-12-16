"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { hasFieldErrors, loginFieldErrors } from "@/lib/forms/validation";
import { AuthError } from "@/lib/auth/types";
import {
  Field,
  FormError,
  SubmitButton,
  TextInput,
} from "./FormFields";

function postAuthPath(completed: boolean, next?: string | null) {
  if (!completed) return "/profile";
  if (next && next.startsWith("/") && !next.startsWith("//")) return next;
  return "/home";
}

export function LoginForm() {
  const { login } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fieldErrors = loginFieldErrors({ email, password });
  const visibleErrors = attempted ? fieldErrors : {};

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setAttempted(true);
    if (hasFieldErrors(fieldErrors)) return;
    setLoading(true);
    try {
      const session = await login({ email, password });
      router.replace(postAuthPath(session.user.profile.completed, next));
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "ورود ناموفق بود. دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />

      <Field label="ایمیل" error={visibleErrors.email}>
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

      <Field label="رمز عبور" error={visibleErrors.password}>
        <TextInput
          type="password"
          name="password"
          autoComplete="current-password"
          dir="ltr"
          className="text-left"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </Field>

      <div className="flex justify-end">
        <Link
          href="/forgot-password"
          className="text-sm font-semibold text-primary-deep hover:underline"
        >
          فراموشی رمز عبور
        </Link>
      </div>

      <SubmitButton loading={loading}>ورود</SubmitButton>
    </form>
  );
}
