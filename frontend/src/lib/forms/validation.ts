// Submit-time field validation shared by the main forms (#40). The forms only
// show these messages after a first submit attempt (`attempted`), but the
// rules themselves are pure so the node Vitest suite can cover them without a
// DOM or a Next runtime.

import { requiresTrack, type AcademicTrack, type Grade } from "@/lib/auth/types";

export type LoginFieldErrors = {
  email?: string;
  password?: string;
};

export type RegisterFieldErrors = {
  fullName?: string;
  email?: string;
  password?: string;
};

export type EmailFieldErrors = {
  email?: string;
};

export type ResetPasswordFieldErrors = {
  password?: string;
  confirm?: string;
};

export type TaskFieldErrors = {
  title?: string;
  subject?: string;
};

export type ProfileFieldErrors = {
  fullName?: string;
  grade?: string;
  track?: string;
  childInviteCode?: string;
};

/** True when any field carries a message, i.e. the submit guard must stop. */
export function hasFieldErrors(errors: object): boolean {
  return Object.values(errors).some(Boolean);
}

export function loginFieldErrors({
  email,
  password,
}: {
  email: string;
  password: string;
}): LoginFieldErrors {
  return {
    email: email.trim() ? undefined : "ایمیل را وارد کنید.",
    password: password ? undefined : "رمز عبور را وارد کنید.",
  };
}

export function registerFieldErrors({
  fullName,
  email,
  password,
}: {
  fullName: string;
  email: string;
  password: string;
}): RegisterFieldErrors {
  return {
    fullName: fullName.trim() ? undefined : "نام و نام خانوادگی را وارد کنید.",
    email: email.trim() ? undefined : "ایمیل را وارد کنید.",
    password: !password
      ? "رمز عبور را وارد کنید."
      : password.length < 8
        ? "رمز عبور باید حداقل ۸ کاراکتر باشد."
        : undefined,
  };
}

export function forgotPasswordFieldErrors({
  email,
}: {
  email: string;
}): EmailFieldErrors {
  return {
    email: email.trim() ? undefined : "ایمیل را وارد کنید.",
  };
}

export function resetPasswordFieldErrors({
  password,
  confirm,
}: {
  password: string;
  confirm: string;
}): ResetPasswordFieldErrors {
  return {
    password: !password
      ? "رمز جدید را وارد کنید."
      : password.length < 8
        ? "رمز جدید باید حداقل ۸ کاراکتر باشد."
        : undefined,
    confirm: !confirm
      ? "تکرار رمز را وارد کنید."
      : confirm !== password
        ? "تکرار رمز با رمز جدید یکی نیست."
        : undefined,
  };
}

export function taskFieldErrors({
  title,
  subject,
}: {
  title: string;
  subject: string;
}): TaskFieldErrors {
  return {
    title: title.trim() ? undefined : "عنوان تسک را وارد کنید.",
    subject: subject ? undefined : "درس مرتبط را انتخاب کنید.",
  };
}

/**
 * Profile edit rules. For a parent, `completed` is `linkedChildrenCount > 0`
 * (backend `ParentProfileData.completed`), so the invite code is only required
 * while no child is linked yet; the backend accepts an empty code once linked.
 */
export function profileFieldErrors({
  fullName,
  isStudent,
  isParent,
  completed,
  grade,
  track,
  childInviteCode,
}: {
  fullName: string;
  isStudent: boolean;
  isParent: boolean;
  completed: boolean;
  grade?: Grade;
  track?: AcademicTrack;
  childInviteCode: string;
}): ProfileFieldErrors {
  return {
    fullName: fullName.trim() ? undefined : "نام و نام خانوادگی را وارد کنید.",
    grade: isStudent && !grade ? "پایه تحصیلی را انتخاب کنید." : undefined,
    track:
      isStudent && grade && requiresTrack(grade) && !track
        ? "رشته تحصیلی را انتخاب کنید."
        : undefined,
    childInviteCode:
      isParent && !completed && !childInviteCode.trim()
        ? "کد دعوت فرزند را وارد کنید."
        : undefined,
  };
}
