import {
  api,
  getApiErrorCode,
  getApiErrorMessage,
} from "@/lib/api/client";
import { readSession } from "@/lib/auth/storage";
import {
  DesktopError,
  type DashboardPrefs,
  type DesktopErrorCode,
  type DesktopResponse,
} from "@/lib/desktop/types";

const DESKTOP_ERROR_CODES: DesktopErrorCode[] = [
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "VALIDATION",
];

function isDesktopErrorCode(value: string | undefined): value is DesktopErrorCode {
  return Boolean(value && DESKTOP_ERROR_CODES.includes(value as DesktopErrorCode));
}

function requireSession() {
  const session = readSession();
  if (!session) {
    throw new DesktopError("UNAUTHORIZED", "لطفاً دوباره وارد شوید.");
  }
  return session;
}

function toDesktopError(error: unknown, fallback: string): DesktopError {
  if (error instanceof DesktopError) return error;
  const code = getApiErrorCode(error);
  const message = getApiErrorMessage(error) ?? fallback;
  return new DesktopError(
    isDesktopErrorCode(code) ? code : "UNAUTHORIZED",
    message,
  );
}

export async function getDesktop(): Promise<DesktopResponse> {
  requireSession();
  try {
    const { data } = await api.get<DesktopResponse>("/dashboard/desktop");
    return data;
  } catch (error) {
    throw toDesktopError(error, "بارگذاری خانه ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getDashboardPrefs(): Promise<DashboardPrefs> {
  requireSession();
  try {
    const { data } = await api.get<DashboardPrefs>("/dashboard/prefs");
    return data;
  } catch (error) {
    throw toDesktopError(error, "بارگذاری تنظیمات خانه ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function updateDashboardPrefs(
  widgets: DashboardPrefs["widgets"],
): Promise<DashboardPrefs> {
  requireSession();
  try {
    const { data } = await api.put<DashboardPrefs>("/dashboard/prefs", {
      widgets,
    });
    return data;
  } catch (error) {
    throw toDesktopError(error, "ذخیره تنظیمات خانه ناموفق بود. دوباره تلاش کنید.");
  }
}
