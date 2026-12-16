"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { hasFieldErrors, registerFieldErrors } from "@/lib/forms/validation";
import { AuthError, isStaffRole, type UserRole } from "@/lib/auth/types";
import { LegalInlineLinks } from "@/components/legal/LegalLinks";
import {
  ConsentCheckbox,
  Field,
  FormError,
  RoleToggle,
  SubmitButton,
  TextInput,
} from "./FormFields";

export function RegisterForm() {
  const { register } = useAuth();
  const router = useRouter();

  const [role, setRole] = useState<UserRole>("student");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [parentalConsent, setParentalConsent] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitHintId = useId();

  const needsParentalConsent = role === "student";
  const canSubmit =
    acceptedTerms && (!needsParentalConsent || parentalConsent);

  const fieldErrors = registerFieldErrors({ fullName, email, password });
  const visibleErrors = attempted ? fieldErrors : {};

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!acceptedTerms) {
      setError("برای ساخت حساب باید قوانین استفاده و حریم خصوصی را بپذیرید.");
      return;
    }
    if (needsParentalConsent && !parentalConsent) {
      setError("برای حساب دانش‌آموز باید تأیید کنید که ولی از حساب مطلع است.");
      return;
    }
    setAttempted(true);
    if (hasFieldErrors(fieldErrors)) return;
    setLoading(true);
    try {
      await register({
        role,
        fullName,
        email,
        password,
        acceptedTerms: true,
        parentalConsent: needsParentalConsent ? true : undefined,
      });
      const next = isStaffRole(role) ? "/home" : "/profile";
      router.replace(next);
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "ثبت‌نام ناموفق بود. دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />

      <RoleToggle value={role} onChange={setRole} />

      <Field label="نام و نام خانوادگی" error={visibleErrors.fullName}>
        <TextInput
          name="fullName"
          autoComplete="name"
          placeholder="مثلاً آوا محمدی"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
        />
      </Field>

      <Field
        label="ایمیل"
        error={visibleErrors.email}
        hint="لینک تأیید به این نشانی می‌آید. تا تأیید، خرید اشتراک ممکن نیست."
      >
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

      <Field label="رمز عبور" error={visibleErrors.password} hint="حداقل ۸ کاراکتر">
        <TextInput
          type="password"
          name="password"
          autoComplete="new-password"
          dir="ltr"
          className="text-left"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={8}
          required
        />
      </Field>

      <div className="space-y-3 rounded-xl border border-border/70 bg-soft/30 px-3.5 py-3">
        <ConsentCheckbox checked={acceptedTerms} onChange={setAcceptedTerms}>
          <LegalInlineLinks /> را خواندم و می‌پذیرم.
        </ConsentCheckbox>
        {needsParentalConsent ? (
          <ConsentCheckbox checked={parentalConsent} onChange={setParentalConsent}>
            ولی از ساخت این حساب مطلع است و با پردازش دادهٔ آموزشی من (از جمله برای زیر ۱۸ سال) موافق است.
          </ConsentCheckbox>
        ) : null}
      </div>

      <SubmitButton
        loading={loading}
        disabled={!canSubmit}
        aria-describedby={!canSubmit ? submitHintId : undefined}
      >
        ساخت حساب
      </SubmitButton>
      {!canSubmit ? (
        <p id={submitHintId} role="status" className="text-center text-xs text-muted-fg">
          {needsParentalConsent
            ? "برای ادامه باید هر دو مورد را تأیید کنید."
            : "برای ادامه باید قوانین استفاده و حریم خصوصی را بپذیرید."}
        </p>
      ) : null}
    </form>
  );
}
