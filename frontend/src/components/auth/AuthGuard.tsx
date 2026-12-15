"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";

type AuthGuardProps = {
  children: React.ReactNode;
  requireAuth?: boolean;
  requireProfile?: boolean;
  guestOnly?: boolean;
};

export function AuthGuard({
  children,
  requireAuth = false,
  requireProfile = false,
  guestOnly = false,
}: AuthGuardProps) {
  const { status, user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "loading") return;

    if (guestOnly && status === "authenticated") {
      const target = user?.profile.completed ? "/home" : "/profile";
      if (pathname !== target) router.replace(target);
      return;
    }

    if (requireAuth && status === "unauthenticated") {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }

    if (requireProfile && user && !user.profile.completed && pathname !== "/profile") {
      router.replace("/profile");
    }
  }, [status, user, guestOnly, requireAuth, requireProfile, router, pathname]);

  if (status === "loading") {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div
          className="h-10 w-10 animate-spin rounded-full border-2 border-soft border-t-primary"
          role="status"
          aria-label="در حال بارگذاری"
        />
      </div>
    );
  }

  if (guestOnly && status === "authenticated") return null;
  if (requireAuth && status === "unauthenticated") return null;
  if (requireProfile && user && !user.profile.completed && pathname !== "/profile") {
    return null;
  }

  return <>{children}</>;
}
