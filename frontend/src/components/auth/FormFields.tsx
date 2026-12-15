"use client";

import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import type { UserRole } from "@/lib/auth/types";

type FieldProps = {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
};

export function Field({ label, error, hint, children }: FieldProps) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-foreground">{label}</span>
      {children}
      {hint && !error ? <span className="mt-1.5 block text-xs text-muted-fg">{hint}</span> : null}
      {error ? (
        <span className="mt-1.5 block text-xs font-medium text-red-600 dark:text-red-400" role="alert">
          {error}
        </span>
      ) : null}
    </label>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  invalid?: boolean;
};

export function TextInput({ invalid, className = "", ...props }: InputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={`field-control ${invalid ? "is-invalid" : ""} ${className}`}
      {...props}
    />
  );
}

type SubmitButtonProps = {
  loading?: boolean;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
};

export function SubmitButton({
  loading,
  disabled,
  children,
  className = "",
}: SubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      className={`btn-primary w-full justify-center disabled:cursor-not-allowed disabled:opacity-70 ${className}`}
    >
      {loading ? "لطفاً صبر کنید…" : children}
    </button>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div
      className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700 dark:border-red-500/35 dark:bg-red-500/10 dark:text-red-300"
      role="alert"
    >
      {message}
    </div>
  );
}

export function FormSuccess({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div
      className="rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-3 text-sm text-primary-deep dark:border-primary/35 dark:bg-primary/10 dark:text-primary"
      role="status"
    >
      {message}
    </div>
  );
}

type ConsentCheckboxProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
};

export function ConsentCheckbox({ checked, onChange, children }: ConsentCheckboxProps) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-2.5 text-sm leading-6">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-border text-primary accent-primary"
      />
      <span className="text-muted-fg">{children}</span>
    </label>
  );
}

type RoleToggleProps = {
  value: UserRole;
  onChange: (value: UserRole) => void;
};

const REGISTER_ROLES: Array<{ id: UserRole; label: string }> = [
  { id: "student", label: "دانش‌آموز" },
  { id: "parent", label: "ولی" },
  { id: "teacher", label: "معلم" },
  { id: "school_admin", label: "مدیر" },
];

export function RoleToggle({ value, onChange }: RoleToggleProps) {
  const id = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold text-foreground">نقش شما</legend>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby={id}>
        <span id={id} className="sr-only">
          نقش شما
        </span>
        {REGISTER_ROLES.map((role) => {
          const selected = value === role.id;
          return (
            <button
              key={role.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(role.id)}
              className={`min-h-12 cursor-pointer rounded-xl border px-3 text-sm font-bold transition ${
                selected
                  ? "border-primary bg-soft text-primary-deep shadow-sm"
                  : "border-border bg-surface text-muted-fg hover:border-primary/40 hover:text-foreground"
              }`}
            >
              {role.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
