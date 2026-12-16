import axios from "axios";
import {
  api,
  getApiErrorCode,
  getApiErrorMessage,
} from "@/lib/api/client";
import { readSession } from "@/lib/auth/storage";
import {
  DashboardError,
  type DashboardErrorCode,
  type ParentDashboardData,
} from "@/lib/dashboard/types";

const DASHBOARD_ERROR_CODES: DashboardErrorCode[] = [
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
];

function isDashboardErrorCode(
  value: string | undefined,
): value is DashboardErrorCode {
  return Boolean(value && DASHBOARD_ERROR_CODES.includes(value as DashboardErrorCode));
}

function requireSession() {
  const session = readSession();
  if (!session) {
    throw new DashboardError("UNAUTHORIZED", "لطفاً دوباره وارد شوید.");
  }
  return session;
}

function toDashboardError(error: unknown, fallback: string): DashboardError {
  if (error instanceof DashboardError) return error;
  const code = getApiErrorCode(error);
  const message = getApiErrorMessage(error) ?? fallback;
  return new DashboardError(isDashboardErrorCode(code) ? code : "UNAUTHORIZED", message);
}

export async function getParentDashboard(
  studentId: string,
): Promise<ParentDashboardData> {
  requireSession();
  try {
    const { data } = await api.get<ParentDashboardData>(
      `/dashboard/parent/${studentId}`,
    );
    return data;
  } catch (error) {
    throw toDashboardError(error, "بارگذاری داشبورد اولیاء ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function downloadWeeklyReportPdf(studentId: string): Promise<void> {
  requireSession();
  try {
    const response = await api.get<Blob>(`/reports/weekly/${studentId}`, {
      responseType: "blob",
    });
    const disposition = response.headers["content-disposition"] as string | undefined;
    const match = disposition?.match(/filename="([^"]+)"/);
    const fileName = match?.[1] ?? `novis-weekly-${studentId.slice(0, 8)}.pdf`;
    const url = URL.createObjectURL(response.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.data instanceof Blob) {
      try {
        const payload = JSON.parse(await error.response.data.text()) as {
          code?: string;
          message?: string;
        };
        throw new DashboardError(
          isDashboardErrorCode(payload.code) ? payload.code : "UNAUTHORIZED",
          payload.message ?? "دانلود گزارش ناموفق بود. دوباره تلاش کنید.",
        );
      } catch (parsed) {
        if (parsed instanceof DashboardError) throw parsed;
      }
    }
    throw toDashboardError(error, "دانلود گزارش ناموفق بود. دوباره تلاش کنید.");
  }
}
