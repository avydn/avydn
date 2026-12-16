import {
  api,
  getApiErrorCode,
  getApiErrorMessage,
} from "@/lib/api/client";
import {
  mapApiProfileToUser,
  mapChildToUser,
  type ApiChildSummary,
  type ApiPendingParentLink,
  type ApiProfile,
} from "@/lib/api/types";
import { readSession, patchSessionUser } from "@/lib/auth/storage";
import {
  AuthError,
  type AuthErrorCode,
  type Session,
  type UpdateProfileInput,
  type User,
} from "@/lib/auth/types";

function toAuthError(error: unknown, fallback: string): AuthError {
  const code = (getApiErrorCode(error) as AuthErrorCode | undefined) ?? "VALIDATION";
  const message = getApiErrorMessage(error) ?? fallback;
  return new AuthError(code, message);
}

export async function fetchMyProfile(): Promise<User> {
  try {
    const { data } = await api.get<ApiProfile>("/me");
    return mapApiProfileToUser(data);
  } catch (error) {
    throw toAuthError(error, "دریافت پروفایل ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function updateMyProfile(
  input: UpdateProfileInput,
): Promise<Session> {
  const session = readSession();
  if (!session) {
    throw new AuthError("UNAUTHORIZED", "لطفاً دوباره وارد شوید.");
  }

  const body: Record<string, unknown> = {
    fullName: input.fullName.trim(),
    phone: input.phone?.trim() || null,
  };

  if (session.user.role === "student") {
    body.grade = input.grade;
    body.track = input.track ?? null;
    body.subjects = input.subjects;
  } else if (session.user.role === "parent") {
    body.childInviteCode = input.childInviteCode?.trim().toUpperCase();
  }

  try {
    const { data } = await api.patch<ApiProfile>("/me", body);
    const user = mapApiProfileToUser(data);
    const next = patchSessionUser(user);
    if (!next) {
      throw new AuthError("UNAUTHORIZED", "لطفاً دوباره وارد شوید.");
    }
    return next;
  } catch (error) {
    throw toAuthError(error, "ذخیره پروفایل ناموفق بود. دوباره تلاش کنید.");
  }
}

export type PendingParentLinkInfo = ApiPendingParentLink;

/** Parent links awaiting this student's approval (#23). */
export async function fetchPendingParentLinks(): Promise<PendingParentLinkInfo[]> {
  try {
    const { data } = await api.get<ApiPendingParentLink[]>("/me/parent-requests");
    return data;
  } catch (error) {
    throw toAuthError(error, "دریافت درخواست‌های اتصال ولی ناموفق بود. دوباره تلاش کنید.");
  }
}

/** Student approves a pending parent link (#23). */
export async function approveParentLink(
  linkId: string,
): Promise<ApiChildSummary> {
  try {
    const { data } = await api.post<ApiChildSummary>(
      `/me/children/${linkId}/approve`,
    );
    return data;
  } catch (error) {
    throw toAuthError(error, "تأیید اتصال ولی ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function fetchMyChildren(): Promise<User[]> {
  try {
    const { data } = await api.get<ApiChildSummary[]>("/me/children");
    return data.map(mapChildToUser);
  } catch (error) {
    throw toAuthError(error, "دریافت لیست فرزندان ناموفق بود. دوباره تلاش کنید.");
  }
}
