"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Check,
  Copy,
  Link2,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import {
  approveParentLink,
  fetchPendingParentLinks,
  type PendingParentLinkInfo,
} from "@/lib/api/profile";
import { loadMyChildren } from "@/lib/profile/children-load";
import {
  ACADEMIC_TRACKS,
  AuthError,
  CYCLE_ORDER,
  GRADE_COVERAGE_LABEL,
  GRADES,
  SUBJECTS,
  getSubjectsForGrade,
  getTextbooksForGrade,
  gradesByCycle,
  requiresTrack,
  type AcademicTrack,
  type Grade,
  type SubjectId,
  type User,
} from "@/lib/auth/types";
import {
  Field,
  FormError,
  FormSuccess,
  SubmitButton,
  TextInput,
} from "@/components/auth/FormFields";
import { hasFieldErrors, profileFieldErrors } from "@/lib/forms/validation";
import { DashboardPage, DashboardPanel } from "@/components/dashboard/ui";
import { ErrorState } from "@/components/ui/ErrorState";

function roleLabel(role: User["role"]) {
  if (role === "parent") return "ولی";
  if (role === "teacher") return "معلم";
  if (role === "school_admin") return "مدیر مدرسه";
  if (role === "platform_admin") return "مدیر پلتفرم";
  return "دانش‌آموز";
}

function InviteCodeCard({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border/70 bg-surface/92 p-4 shadow-[var(--shadow-card)]">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-soft text-primary-strong">
          <Link2 className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-extrabold tracking-tight">کد دعوت شما</h2>
          <p className="mt-1 text-sm leading-7 text-muted-fg">
            این کد را به ولی بدهید تا حساب‌تان را در پروفایل خودش وصل کند. پس
            از وارد کردن کد توسط ولی، درخواست اتصال در همین صفحه نمایش داده
            می‌شود و فقط با تأیید شما فعال می‌شود.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <code
              dir="ltr"
              className="inline-flex min-h-11 items-center rounded-xl border border-border bg-surface px-3.5 font-mono text-sm font-bold tracking-wider text-foreground"
            >
              {code}
            </code>
            <button
              type="button"
              onClick={() => void copyCode()}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-3.5 text-sm font-semibold transition hover:border-primary/40"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-primary-deep" aria-hidden />
                  کپی شد
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-primary-deep" aria-hidden />
                  کپی کد
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Pending parent links awaiting this student's approval (#23). Only shown
 * when a parent has actually requested a link with this student's code.
 */
function PendingParentRequestsCard() {
  const [requests, setRequests] = useState<PendingParentLinkInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void fetchPendingParentLinks()
      .then((links) => {
        if (!cancelled) setRequests(links);
      })
      .catch(() => {
        if (!cancelled) {
          setError("دریافت درخواست‌های اتصال ولی ناموفق بود. دوباره تلاش کنید.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [retryKey]);

  async function approve(linkId: string) {
    setError(null);
    setApprovingId(linkId);
    try {
      await approveParentLink(linkId);
      setRequests((prev) => prev.filter((link) => link.linkId !== linkId));
      setSuccess("اتصال ولی تأیید شد.");
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "تأیید اتصال ولی ناموفق بود. دوباره تلاش کنید.");
    } finally {
      setApprovingId(null);
    }
  }

  if (requests.length === 0 && !error && !success) return null;

  return (
    <section className="rounded-2xl border border-border/70 bg-surface/92 p-4 shadow-[var(--shadow-card)]">
      <h2 className="text-base font-extrabold tracking-tight">درخواست اتصال ولی</h2>
      <p className="mt-1 text-sm leading-7 text-muted-fg">
        یک ولی با کد دعوت شما درخواست اتصال داده است. فقط اگر این شخص را
        می‌شناسید تأیید کنید؛ پس از تأیید، پیشرفت شما برای او دیده می‌شود.
      </p>
      <div className="mt-3 space-y-3">
        {error ? (
          <ErrorState
            message={error}
            onRetry={() => {
              setError(null);
              setRetryKey((key) => key + 1);
            }}
          />
        ) : null}
        <FormSuccess message={success} />
        {requests.map((link) => (
          <div
            key={link.linkId}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-soft/35 px-3.5 py-3"
          >
            <div className="min-w-0">
              <p className="font-bold">{link.parentFullName ?? "ولی"}</p>
              {link.parentEmail ? (
                <p className="mt-0.5 break-all text-xs text-muted-fg" dir="ltr">
                  {link.parentEmail}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              disabled={approvingId === link.linkId}
              onClick={() => void approve(link.linkId)}
              className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-primary-strong px-4 text-sm font-bold text-on-primary transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Check className="h-4 w-4" aria-hidden />
              {approvingId === link.linkId ? "در حال تأیید…" : "تأیید اتصال"}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

export function LinkedChildCard({
  child,
  ready = true,
  error = null,
  onRetry,
}: {
  child: User | null;
  ready?: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  if (error) {
    return (
      <section className="rounded-2xl border border-dashed border-border bg-soft/30 p-4">
        <h2 className="text-base font-extrabold tracking-tight">فرزند متصل</h2>
        <ErrorState className="mt-2" message={error} onRetry={onRetry} />
      </section>
    );
  }

  if (!ready) {
    return (
      <section className="rounded-2xl border border-dashed border-border bg-soft/30 p-4">
        <h2 className="text-base font-extrabold tracking-tight">فرزند متصل</h2>
        <p className="mt-1 text-sm leading-7 text-muted-fg">
          در حال بررسی اتصال فرزند…
        </p>
      </section>
    );
  }

  if (!child) {
    return (
      <section className="rounded-2xl border border-dashed border-border bg-soft/30 p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface text-muted-fg">
            <BookOpen className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h2 className="text-base font-extrabold tracking-tight">فرزند متصل</h2>
            <p className="mt-1 text-sm leading-7 text-muted-fg">
              هنوز حساب دانش‌آموزی با این کد دعوت پیدا نشد. کد را ذخیره کنید تا فرزند به حساب شما وصل شود.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const gradeInfo = GRADES.find((g) => g.value === child.profile.grade);
  const trackLabel = ACADEMIC_TRACKS.find((t) => t.id === child.profile.track)?.label;
  const subjectLabels = SUBJECTS.filter((s) =>
    child.profile.subjects.includes(s.id),
  ).map((s) => s.label);

  return (
    <section className="rounded-2xl border border-border/70 bg-surface/92 p-4 shadow-[var(--shadow-card)]">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-soft text-primary-strong">
          <BookOpen className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-extrabold tracking-tight">فرزند متصل</h2>
          <p className="mt-1 text-sm leading-7 text-muted-fg">
            {child.profile.linkVerified === false
              ? "کد دعوت ارسال شده و در انتظار تأیید دانش‌آموز است. پس از تأیید او در پروفایلش، پیشرفت فرزند اینجا دیده می‌شود."
              : "از روی کد دعوت دانش‌آموز به حساب شما متصل شده است."}
          </p>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-soft/35 px-3.5 py-3">
              <dt className="text-xs text-muted-fg">نام</dt>
              <dd className="mt-0.5 font-bold">{child.profile.fullName}</dd>
            </div>
            <div className="rounded-xl border border-border bg-soft/35 px-3.5 py-3">
              <dt className="text-xs text-muted-fg">پایه</dt>
              <dd className="mt-0.5 font-bold">
                {gradeInfo?.label ?? "—"}
                {trackLabel ? ` · ${trackLabel}` : ""}
              </dd>
            </div>
            <div className="rounded-xl border border-border bg-soft/35 px-3.5 py-3 sm:col-span-2">
              <dt className="text-xs text-muted-fg">دروس تمرکز</dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                {subjectLabels.length > 0 ? (
                  subjectLabels.map((label) => (
                    <span
                      key={label}
                      className="rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-semibold"
                    >
                      {label}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-muted-fg">تعیین نشده</span>
                )}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

function ProfileEditForm({ user }: { user: User }) {
  const { updateProfile } = useAuth();
  const router = useRouter();
  const isStudent = user.role === "student";
  const isParent = user.role === "parent";
  const isFirstSetup = !user.profile.completed;

  const [fullName, setFullName] = useState(user.profile.fullName);
  const [phone, setPhone] = useState(user.profile.phone ?? "");
  const [grade, setGrade] = useState<Grade | undefined>(user.profile.grade);
  const [track, setTrack] = useState<AcademicTrack | undefined>(user.profile.track);
  const [subjects, setSubjects] = useState<SubjectId[]>(user.profile.subjects);
  const [childInviteCode, setChildInviteCode] = useState(
    user.profile.childInviteCode ?? "",
  );
  const [loading, setLoading] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const availableSubjectIds = useMemo(() => {
    if (!grade) return [];
    return getSubjectsForGrade(grade, track);
  }, [grade, track]);

  const availableSubjects = useMemo(
    () => SUBJECTS.filter((item) => availableSubjectIds.includes(item.id)),
    [availableSubjectIds],
  );

  const textbooks = useMemo(() => {
    if (!grade) return [];
    return getTextbooksForGrade(grade, track);
  }, [grade, track]);

  const gradeGroups = useMemo(() => {
    const labels: Record<(typeof CYCLE_ORDER)[number], string> = {
      elementary: "دوره ابتدایی (اول تا ششم)",
      "lower-secondary": "متوسطه اول (هفتم تا نهم)",
      "upper-secondary": "متوسطه دوم (دهم تا دوازدهم)",
    };
    return CYCLE_ORDER.map((cycle) => ({
      id: cycle,
      label: labels[cycle],
      grades: gradesByCycle(cycle),
    }));
  }, []);

  function handleGradeChange(next: Grade | undefined) {
    setGrade(next);
    if (!next || !requiresTrack(next)) {
      setTrack(undefined);
    }
    if (next) {
      const nextIds = new Set(getSubjectsForGrade(next, requiresTrack(next) ? track : undefined));
      setSubjects((prev) => prev.filter((id) => nextIds.has(id)));
    } else {
      setSubjects([]);
    }
  }

  function handleTrackChange(next: AcademicTrack | undefined) {
    setTrack(next);
    if (grade) {
      const nextIds = new Set(getSubjectsForGrade(grade, next));
      setSubjects((prev) => prev.filter((id) => nextIds.has(id)));
    }
  }

  function toggleSubject(id: SubjectId) {
    setSubjects((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  const fieldErrors = profileFieldErrors({
    fullName,
    isStudent,
    isParent,
    completed: user.profile.completed,
    grade,
    track,
    childInviteCode,
  });
  const visibleErrors = attempted ? fieldErrors : {};

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setAttempted(true);
    if (hasFieldErrors(fieldErrors)) return;
    setLoading(true);
    try {
      await updateProfile({
        fullName,
        phone,
        grade,
        track,
        subjects,
        childInviteCode,
      });
      setSuccess("پروفایل ذخیره شد.");
      if (isFirstSetup) {
        router.replace("/home");
      }
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "ذخیره پروفایل ناموفق بود. دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-2xl border border-border/70 bg-surface/92 p-4 shadow-[var(--shadow-card)] sm:p-5"
      noValidate
    >
      <h2 className="text-base font-extrabold tracking-tight">
        {isFirstSetup ? "تکمیل پروفایل" : "ویرایش اطلاعات"}
      </h2>
      <p className="mt-1 text-sm leading-7 text-muted-fg">
        {isStudent
          ? `${GRADE_COVERAGE_LABEL}، رشته (متوسطه دوم) و دروس تمرکز را مطابق کتاب درسی وزارت تنظیم کنید.`
          : isParent
            ? "کد دعوت فرزند را وارد کنید تا پس از تأیید دانش‌آموز، پیشرفت او در خانه ولی دیده شود."
            : "نام نمایشی و شماره تماس خود را برای پنل معلم یا مدیر به‌روز کنید."}
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <FormError message={error} />
          <FormSuccess message={success} />
        </div>

        <Field label="نام و نام خانوادگی" error={visibleErrors.fullName}>
          <TextInput
            name="fullName"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
        </Field>

        <Field label="شماره موبایل" hint="اختیاری — برای اعلان‌ها">
          <TextInput
            name="phone"
            type="tel"
            inputMode="tel"
            dir="ltr"
            className="text-left"
            placeholder="0912…"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </Field>

        {isStudent ? (
          <>
            <div className={grade && requiresTrack(grade) ? undefined : "sm:col-span-2"}>
              <Field
                label="پایه تحصیلی"
                error={visibleErrors.grade}
                hint={`${GRADE_COVERAGE_LABEL} — ابتدایی، متوسطه اول و متوسطه دوم`}
              >
              <select
                name="grade"
                value={grade ?? ""}
                onChange={(e) =>
                  handleGradeChange(
                    e.target.value ? (Number(e.target.value) as Grade) : undefined,
                  )
                }
                className="field-control cursor-pointer"
                required
              >
                <option value="" disabled>
                  انتخاب پایه (اول تا دوازدهم)
                </option>
                {gradeGroups.map((group) => (
                  <optgroup key={group.id} label={group.label}>
                    {group.grades.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Field>
            </div>

            {grade && requiresTrack(grade) ? (
              <Field label="رشته تحصیلی" error={visibleErrors.track}>
                <select
                  name="track"
                  value={track ?? ""}
                  onChange={(e) =>
                    handleTrackChange(
                      e.target.value ? (e.target.value as AcademicTrack) : undefined,
                    )
                  }
                  className="field-control cursor-pointer"
                  required
                >
                  <option value="" disabled>
                    انتخاب رشته
                  </option>
                  {ACADEMIC_TRACKS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}

            <fieldset className="sm:col-span-2">
              <legend className="mb-2 text-sm font-semibold text-foreground">
                دروس مورد تمرکز
              </legend>
              {!grade ? (
                <p className="text-sm text-muted-fg">ابتدا پایه را انتخاب کنید.</p>
              ) : grade >= 10 && !track ? (
                <p className="text-sm text-muted-fg">برای دیدن دروس، رشته را انتخاب کنید.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {availableSubjects.map((subject) => {
                    const selected = subjects.includes(subject.id);
                    return (
                      <button
                        key={subject.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleSubject(subject.id)}
                        className={`min-h-11 cursor-pointer rounded-xl border px-3 text-sm font-bold transition ${
                          selected
                            ? "border-primary bg-soft text-primary-strong"
                            : "border-border bg-surface text-muted-fg hover:border-primary/40 hover:text-foreground"
                        }`}
                      >
                        {subject.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </fieldset>

            {textbooks.length > 0 && grade != null && (grade < 10 || track) ? (
              <section className="rounded-xl border border-border bg-soft/25 p-4 sm:col-span-2">
                <h3 className="text-sm font-extrabold tracking-tight">
                  کتب درسی رسمی این پایه
                </h3>
                <p className="mt-1 text-xs leading-6 text-muted-fg">
                  چاپ سازمان پژوهش و برنامه‌ریزی آموزشی — وزارت آموزش و پرورش
                </p>
                <ul className="mt-3 grid max-h-48 gap-1.5 overflow-y-auto text-sm sm:grid-cols-2">
                  {textbooks.map((book) => (
                    <li
                      key={book.id}
                      className="flex items-start gap-2 rounded-lg border border-border/70 bg-surface px-3 py-2"
                    >
                      <BookOpen
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary-deep"
                        aria-hidden
                      />
                      <span className="leading-6">{book.title}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        ) : isParent ? (
          <div className="sm:col-span-2">
            <Field
              label="کد دعوت فرزند"
              error={visibleErrors.childInviteCode}
              hint="کد را از پروفایل دانش‌آموز بگیرید — کد‌های جدید ۸ نویسه‌ای‌اند و کد‌های قدیمی ۴ نویسه‌ای هم پذیرفته می‌شوند"
            >
            <TextInput
              name="childInviteCode"
              dir="ltr"
              className="text-left font-mono tracking-wider"
              placeholder="NOVIS-XXXXXXXX"
              value={childInviteCode}
              onChange={(e) => setChildInviteCode(e.target.value.toUpperCase())}
              required={!user.profile.completed}
            />
            </Field>
          </div>
        ) : null}

        <div className="sm:col-span-2">
          <SubmitButton loading={loading}>
            {isFirstSetup ? "تکمیل پروفایل و ادامه" : "ذخیره تغییرات"}
          </SubmitButton>
        </div>
      </div>
    </form>
  );
}

export function ProfileWorkspace() {
  const { user } = useAuth();
  const [linkedChild, setLinkedChild] = useState<User | null>(null);
  const [childrenReady, setChildrenReady] = useState(false);
  const [childrenError, setChildrenError] = useState<string | null>(null);
  const [childrenRetryKey, setChildrenRetryKey] = useState(0);
  const canLoadChild = Boolean(
    user && user.role === "parent" && user.profile.completed,
  );

  useEffect(() => {
    if (!canLoadChild) return;

    let cancelled = false;
    void loadMyChildren().then((result) => {
      if (cancelled) return;
      setChildrenReady(true);
      if (result.status === "error") {
        setChildrenError(result.message);
        return;
      }
      setChildrenError(null);
      setLinkedChild(result.children[0] ?? null);
    });

    return () => {
      cancelled = true;
    };
  }, [canLoadChild, user, childrenRetryKey]);

  if (!user) return null;

  const child = canLoadChild ? linkedChild : null;

  const isStudent = user.role === "student";
  const gradeLabel = GRADES.find((g) => g.value === user.profile.grade)?.label;
  const trackLabel = ACADEMIC_TRACKS.find((t) => t.id === user.profile.track)?.label;
  const inviteCode = user.profile.inviteCode;

  return (
    <DashboardPage>
      <div className="grid gap-3 lg:grid-cols-12 lg:items-start">
        <div className="space-y-3 lg:col-span-5">
          <DashboardPanel padding="p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary-deep text-on-primary">
                <UserRound className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-primary-deep">پروفایل</p>
                <h1 className="text-xl font-extrabold tracking-tight">
                  {user.profile.fullName || "حساب کاربری"}
                </h1>
                <p className="mt-1 break-words text-xs leading-6 text-muted-fg">
                  {roleLabel(user.role)}
                  {" · "}
                  <span dir="ltr" className="inline break-all">
                    {user.email}
                  </span>
                  {gradeLabel ? ` · ${gradeLabel}` : ""}
                  {trackLabel ? ` · ${trackLabel}` : ""}
                  {!user.profile.completed
                    ? " — قبل از ورود به خانه، پروفایل را کامل کنید."
                    : " — اطلاعات شما با سرور همگام است."}
                </p>
              </div>
            </div>
          </DashboardPanel>
          {isStudent && inviteCode ? <InviteCodeCard code={inviteCode} /> : null}
          {isStudent ? <PendingParentRequestsCard /> : null}
          {!isStudent && user.profile.completed ? (
            <LinkedChildCard
              child={child}
              ready={childrenReady}
              error={childrenError}
              onRetry={() => {
                setChildrenError(null);
                setChildrenReady(false);
                setChildrenRetryKey((key) => key + 1);
              }}
            />
          ) : null}
        </div>
        <div className="lg:col-span-7">
          <ProfileEditForm key={user.id} user={user} />
        </div>
      </div>
    </DashboardPage>
  );
}
