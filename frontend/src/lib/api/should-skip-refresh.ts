// Segment-aware matcher for the auth paths excluded from the 401 refresh
// retry in `client.ts` (#50).
//
// The old check was `url.includes("/auth/login")` on the whole axios URL, so
// `/exams?next=/auth/login` or `/auth/login-history` were wrongly treated as
// auth endpoints (no refresh, raw 401 to the user), while odd URL shapes could
// slip through. Matching is now done on pathname segments: query/hash are
// ignored, empty segments (trailing slash, `//`) collapse, and the action
// right after the `auth` segment must be exactly one of the excluded ones.
// Like the old substring check, matching stays case-sensitive.

const SINGLE_SEGMENT_ACTIONS = new Set([
  "login",
  "register",
  "refresh",
  "logout",
  "password",
]);

/** Pathname of a relative or absolute URL, without query or hash. */
function pathnameOf(url: string): string {
  const withoutHash = url.split("#")[0];
  const withoutQuery = withoutHash.split("?")[0];

  // Absolute URL (http://host/..., https://host/...): keep only the path.
  const scheme = /^[a-zA-Z][a-zA-Z\d+.-]*:\/\/[^/]*/.exec(withoutQuery);
  if (scheme) return withoutQuery.slice(scheme[0].length);

  // Protocol-relative URL (//host/...): same treatment.
  if (withoutQuery.startsWith("//")) {
    const hostEnd = withoutQuery.indexOf("/", 2);
    return hostEnd === -1 ? "" : withoutQuery.slice(hostEnd);
  }

  return withoutQuery;
}

/**
 * True when a 401 on this URL must not attempt a token refresh/retry:
 * `/auth/login`, `/auth/register`, `/auth/refresh`, `/auth/logout`,
 * `/auth/password[/...]` or `/auth/email/verify[/...]` (optionally prefixed,
 * e.g. `/api/v1/auth/login`, and with any query/hash).
 */
export function shouldSkipRefresh(url: string | null | undefined): boolean {
  if (!url) return false;

  const segments = pathnameOf(url).split("/").filter(Boolean);
  const authIndex = segments.indexOf("auth");
  if (authIndex === -1) return false;

  const action = segments[authIndex + 1];
  if (!action) return false;
  if (SINGLE_SEGMENT_ACTIONS.has(action)) return true;

  return action === "email" && segments[authIndex + 2] === "verify";
}
