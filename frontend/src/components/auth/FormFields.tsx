"use client";

import {
  cloneElement,
  isValidElement,
  useId,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import { deriveFieldAria, type FieldControlProps } from "@/lib/a11y/form-field";
import type { UserRole } from "@/lib/auth/types";

type FieldProps = {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
};

/**
 * Wraps one form control and wires its label/hint/error message to it
 * (#40, #206): the control is named by the label span only
 * (`aria-labelledby`), the hint is an `aria-describedby` description, and the
 * error is exposed with `aria-invalid` + `aria-errormessage`. Hint/error live
 * outside the `<label>` so they never leak into the accessible name.
 */
export function Field({ label, error, hint, children }: FieldProps) {
  const id = useId();
  const childDescribedBy = isValidElement(children)
    ? (children.props as FieldControlProps)["aria-describedby"]
    : undefined;
  const { labelId, hintId, errorId, controlProps } = deriveFieldAria(id, {
    hint,
    error,
    describedBy: childDescribedBy,
  });

  return (
    <div className="block">
      <label className="block">
        <span
          id={labelId}
          className="mb-1.5 block text-sm font-semibold text-foreground"
        >
          {label}
        </span>
        {isValidElement(children)
          ? cloneElement(children as ReactElement<FieldControlProps>, controlProps)
          : children}
      </label>
      {hint && !error ? (
        <span id={hintId} className="mt-1.5 block text-xs text-muted-fg">
          {hint}
        </span>
      ) : null}
      {error ? (
        // Callers only surface Field errors after a submit attempt, so the
        // alert role announces a change rather than initial content; the
        // error is also referenced by aria-errormessage on the control.
        <span
          id={errorId}
          className="mt-1.5 block text-xs font-medium text-danger"
          role="alert"
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement>;

export function TextInput({ className = "", ...props }: InputProps) {
  return <input className={`field-control ${className}`} {...props} />;
}

type SubmitButtonProps = {
  loading?: boolean;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
  "aria-describedby"?: string;
};

export function SubmitButton({
  loading,
  disabled,
  children,
  className = "",
  "aria-describedby": ariaDescribedBy,
}: SubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      aria-describedby={ariaDescribedBy}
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
      className="rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-3 text-sm text-danger-deep"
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
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-start gap-2.5 text-sm leading-6">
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
                  ? "border-primary bg-soft text-primary-strong shadow-sm"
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
