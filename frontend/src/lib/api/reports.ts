import axios from "axios";
import {
  api,
  getApiErrorCode,
  getApiErrorMessage,
} from "@/lib/api/client";
import { readSession } from "@/lib/auth/storage";
import { ReportsError, type RankEstimate, type ReportCard } from "@/lib/reports/types";

function requireSession() {
  if (!readSession()) {
    throw new ReportsError("UNAUTHORIZED", "لطفاً دوباره وارد شوید.");
  }
}

function toError(error: unknown, fallback: string): ReportsError {
  if (error instanceof ReportsError) return error;
  return new ReportsError(
    getApiErrorCode(error) ?? "VALIDATION",
    getApiErrorMessage(error) ?? fallback,
  );
}

export async function getRankEstimate(): Promise<RankEstimate> {
  requireSession();
  try {
    const { data } = await api.get<RankEstimate>("/dashboard/student/estimate");
    return data;
  } catch (error) {
    throw toError(error, "تخمین رتبه در دسترس نیست.");
  }
}

export async function getReportCard(
  studentId: string,
  period: { from?: string; to?: string } = {},
): Promise<ReportCard> {
  requireSession();
  try {
    const { data } = await api.get<ReportCard>(
      `/reports/report-card/${studentId}`,
      { params: period },
    );
    return data;
  } catch (error) {
    throw toError(error, "بارگذاری کارنامه ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function downloadReportCardPdf(
  studentId: string,
  period: { from?: string; to?: string } = {},
): Promise<void> {
  requireSession();
  try {
    const response = await api.get<Blob>(
      `/reports/report-card/${studentId}/pdf`,
      { responseType: "blob", params: period },
    );
    const disposition = response.headers["content-disposition"] as string | undefined;
    const match = disposition?.match(/filename="([^"]+)"/);
    const fileName = match?.[1] ?? `novis-report-card-${studentId.slice(0, 8)}.pdf`;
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
          message?: string;
        };
        throw new ReportsError("VALIDATION", payload.message ?? "دانلود ناموفق بود. دوباره تلاش کنید.");
      } catch (inner) {
        if (inner instanceof ReportsError) throw inner;
      }
    }
    throw toError(error, "دانلود کارنامه ناموفق بود. دوباره تلاش کنید.");
  }
}
