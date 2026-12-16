import {
  api,
  getApiErrorCode,
  getApiErrorMessage,
  tokensToSession,
} from "@/lib/api/client";
import type { AuthTokensResponse } from "@/lib/api/types";
import { readSession, writeSession } from "@/lib/auth/storage";
import {
  AuthError,
  type AuthCredentials,
  type AuthErrorCode,
  type RegisterInput,
  type Session,
} from "@/lib/auth/types";

const ERROR_MESSAGES: Partial<Record<AuthErrorCode, string>> = {
  INVALID_CREDENTIALS: "ایمیل یا رمز عبور نادرست است.",
  EMAIL_TAKEN: "این ایمیل قبلاً ثبت شده است.",
  WEAK_PASSWORD: "رمز عبور باید حداقل ۸ کاراکتر باشد.",
  NOT_FOUND: "حسابی با این ایمیل پیدا نشد.",
  UNAUTHORIZED: "لطفاً دوباره وارد شوید.",
  VALIDATION: "اطلاعات وارد شده معتبر نیست.",
  INACTIVE_ACCOUNT: "این حساب غیرفعال است.",
  RATE_LIMIT: "تعداد تلاش‌ها زیاد است. کمی بعد دوباره تلاش کنید.",
  TOKEN_INVALID: "این پیوند نامعتبر یا منقضی است. دوباره درخواست کنید.",
  EMAIL_NOT_VERIFIED: "ابتدا ایمیل حساب را تأیید کنید. تا آن زمان خرید اشتراک ممکن نیست.",
  TERMS_NOT_ACCEPTED: "برای ادامه باید قوانین استفاده و حریم خصوصی را بپذیرید.",
  PARENTAL_CONSENT_REQUIRED:
    "برای حساب دانش‌آموز باید تأیید کنید که ولی از حساب مطلع است.",
};

function toAuthError(error: unknown, fallback: string): AuthError {
  const code = (getApiErrorCode(error) as AuthErrorCode | undefined) ?? "UNAUTHORIZED";
  const message =
    ERROR_MESSAGES[code] ?? getApiErrorMessage(error) ?? fallback;
  return new AuthError(code, message);
}

async function persistAuth(data: AuthTokensResponse): Promise<Session> {
  const session = tokensToSession(data);
  writeSession(session);
  return session;
}

export async function loginApi(input: AuthCredentials): Promise<Session> {
  try {
    const { data } = await api.post<AuthTokensResponse>("/auth/login", {
      email: input.email.trim().toLowerCase(),
      password: input.password,
    });
    return persistAuth(data);
  } catch (error) {
    throw toAuthError(error, "ورود ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function registerApi(input: RegisterInput): Promise<Session> {
  try {
    const { data } = await api.post<AuthTokensResponse>("/auth/register", {
      email: input.email.trim().toLowerCase(),
      password: input.password,
      fullName: input.fullName.trim(),
      role: input.role,
      acceptedTerms: input.acceptedTerms,
      parentalConsent: input.parentalConsent,
    });
    return persistAuth(data);
  } catch (error) {
    throw toAuthError(error, "ثبت‌نام ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function logoutApi(): Promise<void> {
  const session = readSession();
  if (!session?.refreshToken) return;
  try {
    await api.post("/auth/logout", { refreshToken: session.refreshToken });
  } catch (error) {
    // #42: a failed revoke keeps the local session valid, so callers can
    // explain the failure and offer a retry instead of pretending success.
    // Keep the backend message when there is one; never the generic
    // "please log in again" mapping, which would be misleading here.
    const code = (getApiErrorCode(error) as AuthErrorCode | undefined) ?? "UNAUTHORIZED";
    throw new AuthError(
      code,
      getApiErrorMessage(error) ?? "خروج از حساب ناموفق بود. دوباره تلاش کنید.",
    );
  }
}

export async function requestPasswordResetApi(email: string): Promise<{ ok: true }> {
  try {
    const { data } = await api.post<{ ok: true }>("/auth/password/reset", {
      email: email.trim().toLowerCase(),
    });
    return data;
  } catch (error) {
    throw toAuthError(error, "درخواست ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function confirmPasswordResetApi(
  token: string,
  password: string,
): Promise<{ ok: true }> {
  try {
    const { data } = await api.post<{ ok: true }>("/auth/password/reset/confirm", {
      token,
      password,
    });
    return data;
  } catch (error) {
    throw toAuthError(error, "تغییر رمز ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function verifyEmailApi(token: string): Promise<{ ok: true }> {
  try {
    const { data } = await api.post<{ ok: true }>("/auth/email/verify", { token });
    return data;
  } catch (error) {
    throw toAuthError(error, "تأیید ایمیل ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function resendVerificationApi(): Promise<{ ok: true }> {
  try {
    const { data } = await api.post<{ ok: true }>("/auth/email/resend");
    return data;
  } catch (error) {
    throw toAuthError(error, "ارسال مجدد ناموفق بود. دوباره تلاش کنید.");
  }
}
