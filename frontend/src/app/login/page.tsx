import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = {
  title: "ورود | Novis",
  description: "ورود به حساب کاربری Novis",
};

export default function LoginPage() {
  return (
    <AuthGuard guestOnly>
      <AuthShell
        title="ورود به Novis"
        subtitle="با ایمیل و رمز عبور وارد شوید."
        footer={
          <>
            حساب ندارید؟{" "}
            <Link href="/register" className="font-semibold text-primary-deep hover:underline">
              ثبت‌نام رایگان
            </Link>
          </>
        }
      >
        <Suspense
          fallback={
            <div className="flex justify-center py-10">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-soft border-t-primary" />
            </div>
          }
        >
          <LoginForm />
        </Suspense>
      </AuthShell>
    </AuthGuard>
  );
}
