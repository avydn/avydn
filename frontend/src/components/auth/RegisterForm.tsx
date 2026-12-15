"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/contexts/auth-context";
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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsParentalConsent = role === "student";
  const canSubmit =
    acceptedTerms && (!needsParentalConsent || parentalConsent);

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
      setError(err instanceof AuthError ? err.message : "ثبت‌نام ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />

      <RoleToggle value={role} onChange={setRole} />

      <Field label="نام و نام خانوادگی">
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

      <Field label="رمز عبور" hint="حداقل ۸ کاراکتر">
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

      <SubmitButton loading={loading} disabled={!canSubmit}>
        ساخت حساب
      </SubmitButton>
    </form>
  );
}
