import {
  api,
  getApiErrorCode,
  getApiErrorMessage,
} from "@/lib/api/client";
import { readSession } from "@/lib/auth/storage";
import {
  PlannerError,
  type GeneratePlanInput,
  type GeneratedStudyPlan,
  type PlanItemInput,
  type StudyPlan,
  type StudyPlanStatus,
} from "@/lib/planner/types";

function requireSession() {
  if (!readSession()) {
    throw new PlannerError("UNAUTHORIZED", "لطفاً دوباره وارد شوید.");
  }
}

function toPlannerError(error: unknown, fallback: string): PlannerError {
  if (error instanceof PlannerError) return error;
  return new PlannerError(
    getApiErrorCode(error) ?? "VALIDATION",
    getApiErrorMessage(error) ?? fallback,
  );
}

export async function generateStudyPlan(
  input: GeneratePlanInput,
): Promise<GeneratedStudyPlan> {
  requireSession();
  try {
    const { data } = await api.post<GeneratedStudyPlan>(
      "/study/plans/generate",
      input,
      { timeout: 120_000 },
    );
    return data;
  } catch (error) {
    throw toPlannerError(error, "ساخت برنامه ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function listStudyPlans(
  status?: StudyPlanStatus,
): Promise<StudyPlan[]> {
  requireSession();
  try {
    const { data } = await api.get<StudyPlan[]>("/study/plans", {
      params: status ? { status } : undefined,
    });
    return data;
  } catch (error) {
    throw toPlannerError(error, "بارگذاری برنامه‌ها ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getStudyPlan(id: string): Promise<StudyPlan> {
  requireSession();
  try {
    const { data } = await api.get<StudyPlan>(`/study/plans/${id}`);
    return data;
  } catch (error) {
    throw toPlannerError(error, "برنامه پیدا نشد.");
  }
}

export async function updateStudyPlan(
  id: string,
  patch: { title?: string; rationale?: string | null; items?: PlanItemInput[] },
): Promise<StudyPlan> {
  requireSession();
  try {
    const { data } = await api.patch<StudyPlan>(`/study/plans/${id}`, patch);
    return data;
  } catch (error) {
    throw toPlannerError(error, "ویرایش برنامه ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function applyStudyPlan(id: string): Promise<StudyPlan> {
  requireSession();
  try {
    const { data } = await api.post<StudyPlan>(`/study/plans/${id}/apply`);
    return data;
  } catch (error) {
    throw toPlannerError(error, "اعمال برنامه ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function deleteStudyPlan(id: string): Promise<void> {
  requireSession();
  try {
    await api.delete(`/study/plans/${id}`);
  } catch (error) {
    throw toPlannerError(error, "حذف برنامه ناموفق بود. دوباره تلاش کنید.");
  }
}
