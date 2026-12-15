import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export const metadata: Metadata = {
  title: "رمز جدید | Novis",
  description: "تعیین رمز عبور جدید حساب Novis",
};

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="تعیین رمز جدید"
      subtitle="رمز جدید را وارد کنید. این پیوند یک‌بارمصرف است و تا ۶۰ دقیقه اعتبار دارد."
    >
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
