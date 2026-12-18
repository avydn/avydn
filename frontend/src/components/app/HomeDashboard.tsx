"use client";

import Link from "next/link";
import { ClipboardList, Library } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { ParentHome } from "@/components/dashboard/ParentHome";
import { StudentDesktop } from "@/components/desktop/StudentDesktop";
import {
  DashboardPage,
  DashboardPanel,
  PageHero,
} from "@/components/dashboard/ui";

function StaffHome({ roleLabel }: { roleLabel: string }) {
  return (
    <DashboardPage>
      <PageHero
        kicker={roleLabel}
        title="خوش آمدید"
        description="بانک سوال را مدیریت کنید و از آزمون‌ساز برای ساخت آزمون استفاده کنید."
      />
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <DashboardPanel hover>
          <Link href="/exams" className="flex items-start gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-soft text-primary-strong">
              <ClipboardList className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h2 className="font-extrabold">آزمون‌ساز هوشمند</h2>
              <p className="mt-1 text-sm leading-7 text-muted-fg">
                فیلتر بانک سوال، تولید خودکار، آرشیو و خروجی PDF.
              </p>
            </div>
          </Link>
        </DashboardPanel>
        <DashboardPanel hover>
          <Link href="/question-bank" className="flex items-start gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-soft text-primary-strong">
              <Library className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h2 className="font-extrabold">بانک سوال</h2>
              <p className="mt-1 text-sm leading-7 text-muted-fg">
                سوالات تألیفی، اشتراک با معلمان، و ویرایش بانک رسمی برای مدیر.
              </p>
            </div>
          </Link>
        </DashboardPanel>
      </div>
    </DashboardPage>
  );
}

export function HomeDashboard() {
  const { user } = useAuth();
  if (!user) return null;

  if (user.role === "student") {
    return <StudentDesktop />;
  }

  if (user.role === "parent") {
    return <ParentHome />;
  }

  return (
    <StaffHome
      roleLabel={
        user.role === "teacher"
          ? "پنل معلم"
          : user.role === "platform_admin"
            ? "پنل پلتفرم"
            : "پنل مدیر مدرسه"
      }
    />
  );
}
