import {
  api,
  getApiErrorCode,
  getApiErrorMessage,
} from "@/lib/api/client";
import { readSession } from "@/lib/auth/storage";
import {
  StudyError,
  type CreateStudySessionInput,
  type StudyListQuery,
  type StudyRange,
  type StudySessionList,
  type StudySessionMutation,
  type StudyStats,
  type UpdateStudySessionInput,
} from "@/lib/study/types";

function requireSession() {
  if (!readSession()) {
    throw new StudyError("UNAUTHORIZED", "لطفاً دوباره وارد شوید.");
  }
}

function toStudyError(error: unknown, fallback: string): StudyError {
  if (error instanceof StudyError) return error;
  return new StudyError(
    getApiErrorCode(error) ?? "VALIDATION",
    getApiErrorMessage(error) ?? fallback,
  );
}

export async function createStudySession(
  input: CreateStudySessionInput,
): Promise<StudySessionMutation> {
  requireSession();
  try {
    const { data } = await api.post<StudySessionMutation>(
      "/study/sessions",
      input,
    );
    return data;
  } catch (error) {
    throw toStudyError(error, "ثبت جلسه مطالعه ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function listStudySessions(
  query: StudyListQuery = {},
): Promise<StudySessionList> {
  requireSession();
  try {
    const { data } = await api.get<StudySessionList>("/study/sessions", {
      params: query,
    });
    return data;
  } catch (error) {
    throw toStudyError(error, "بارگذاری جلسات مطالعه ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function updateStudySession(
  id: string,
  input: UpdateStudySessionInput,
): Promise<StudySessionMutation> {
  requireSession();
  try {
    const { data } = await api.patch<StudySessionMutation>(
      `/study/sessions/${id}`,
      input,
    );
    return data;
  } catch (error) {
    throw toStudyError(error, "ویرایش جلسه مطالعه ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function deleteStudySession(id: string): Promise<void> {
  requireSession();
  try {
    await api.delete(`/study/sessions/${id}`);
  } catch (error) {
    throw toStudyError(error, "حذف جلسه مطالعه ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getStudyStats(
  range: StudyRange = "week",
): Promise<StudyStats> {
  requireSession();
  try {
    const { data } = await api.get<StudyStats>("/study/stats", {
      params: { range },
    });
    return data;
  } catch (error) {
    throw toStudyError(error, "بارگذاری آمار مطالعه ناموفق بود. دوباره تلاش کنید.");
  }
}

/** Weekly target is stored on the student profile (PATCH /me/study-target). */
export async function updateStudyTarget(
  weeklyStudyTargetMinutes: number,
): Promise<number> {
  requireSession();
  try {
    const { data } = await api.patch<{ weeklyStudyTargetMinutes: number }>(
      "/me/study-target",
      { weeklyStudyTargetMinutes },
    );
    return data.weeklyStudyTargetMinutes;
  } catch (error) {
    throw toStudyError(error, "ذخیره هدف مطالعه ناموفق بود. دوباره تلاش کنید.");
  }
}
