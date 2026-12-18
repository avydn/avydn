"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Library, Pencil, Plus } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { listQuestionBank } from "@/lib/api/exams";
import { toFaDigits } from "@/lib/calendar/jalali";
import { GRADES, SUBJECTS, getSubjectLabel, isSubjectId } from "@/lib/curriculum";
import { Field, TextInput } from "@/components/auth/FormFields";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  DashboardPage,
  DashboardPanel,
  PageHero,
} from "@/components/dashboard/ui";
import {
  DIFFICULTY_LABELS,
  ExamError,
  TYPE_LABELS,
  VISIBILITY_LABELS,
  canManageQuestionBank,
  type QuestionBankItem,
  type QuestionDifficulty,
  type QuestionScope,
  type QuestionType,
} from "@/lib/exams/types";

const SCOPES: Array<{ id: QuestionScope; label: string }> = [
  { id: "mine", label: "سوالات من" },
  { id: "shared", label: "اشتراکی معلمان" },
  { id: "catalog", label: "بانک رسمی" },
  { id: "all", label: "همهٔ قابل‌مشاهده" },
];

export function QuestionBankWorkspace() {
  const { user } = useAuth();
  const router = useRouter();
  const [scope, setScope] = useState<QuestionScope>("mine");
  const [grade, setGrade] = useState<number | "">("");
  const [subject, setSubject] = useState("");
  const [type, setType] = useState<QuestionType | "">("");
  const [difficulty, setDifficulty] = useState<QuestionDifficulty | "">("");
  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const [includeInactive, setIncludeInactive] = useState(true);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<QuestionBankItem[]>([]);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const allowed = canManageQuestionBank(user?.role);

  useEffect(() => {
    if (user && !allowed) router.replace("/home");
  }, [user, allowed, router]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const next = searchInput.trim();
      setQ(next);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(handle);
  }, [searchInput]);

  useEffect(() => {
    if (!user || !allowed) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await listQuestionBank({
          scope,
          grade: grade || undefined,
          subject: subject || undefined,
          type: type || undefined,
          difficulty: difficulty || undefined,
          q: q.trim() || undefined,
          includeInactive,
          page,
          pageSize: 20,
        });
        if (cancelled) return;
        setItems(result.items);
        setTotal(result.total);
        setPageSize(result.pageSize);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ExamError
              ? err.message
              : "بارگذاری بانک سوال ناموفق بود. دوباره تلاش کنید.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, allowed, scope, grade, subject, type, difficulty, q, includeInactive, page, reloadKey]);

  if (!user || !allowed) return null;

  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  return (
    <DashboardPage>
      <PageHero
        kicker="محتوای آموزشی"
        title="بانک سوال"
        description="سوالات تألیفی شما پیش‌فرض خصوصی‌اند. اشتراک با معلمان اختیاری است و دانش‌آموز صورت سوالات تألیفی را در بانک نمی‌بیند."
        action={
          <Link
            href="/question-bank/new"
            className="btn-primary inline-flex min-h-11 items-center gap-2 px-4"
          >
            <Plus className="h-4 w-4" aria-hidden />
            سوال جدید
          </Link>
        }
        meta={
          <span className="rounded-xl border border-border bg-soft/50 px-3 py-2 text-xs font-bold text-muted-fg">
            {toFaDigits(total)} سوال
          </span>
        }
      />

      <DashboardPanel className="mt-4" padding="p-3">
        <div className="flex flex-wrap gap-2">
          {SCOPES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setScope(item.id);
                setPage(1);
              }}
              className={`min-h-11 rounded-xl border px-3 text-sm font-bold ${
                scope === item.id
                  ? "border-primary bg-soft text-primary-strong"
                  : "border-border text-muted-fg"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="پایه">
            <select
              className="field-control"
              value={grade}
              onChange={(e) => {
                setGrade(e.target.value ? Number(e.target.value) : "");
                setPage(1);
              }}
            >
              <option value="">همه پایه‌ها</option>
              {GRADES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="درس">
            <select
              className="field-control"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setPage(1);
              }}
            >
              <option value="">همه درس‌ها</option>
              {SUBJECTS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="نوع">
            <select
              className="field-control"
              value={type}
              onChange={(e) => {
                setType(e.target.value as QuestionType | "");
                setPage(1);
              }}
            >
              <option value="">همه انواع</option>
              {(Object.keys(TYPE_LABELS) as QuestionType[]).map((item) => (
                <option key={item} value={item}>
                  {TYPE_LABELS[item]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="سطح">
            <select
              className="field-control"
              value={difficulty}
              onChange={(e) => {
                setDifficulty(e.target.value as QuestionDifficulty | "");
                setPage(1);
              }}
            >
              <option value="">همه سطوح</option>
              {(Object.keys(DIFFICULTY_LABELS) as QuestionDifficulty[]).map(
                (item) => (
                  <option key={item} value={item}>
                    {DIFFICULTY_LABELS[item]}
                  </option>
                ),
              )}
            </select>
          </Field>
          <Field label="جستجو">
            <TextInput
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="صورت سوال یا مبحث"
            />
          </Field>
        </div>
        <label className="mt-3 flex min-h-11 items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={includeInactive}
            onChange={(e) => {
              setIncludeInactive(e.target.checked);
              setPage(1);
            }}
          />
          نمایش سوالات غیرفعال
        </label>
      </DashboardPanel>

      {error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setError(null);
            setReloadKey((key) => key + 1);
          }}
        />
      ) : null}

      <div className="mt-4 grid gap-3">
        {loading ? (
          <DashboardPanel>
            <p className="text-sm text-muted-fg">در حال بارگذاری…</p>
          </DashboardPanel>
        ) : items.length === 0 ? (
          <DashboardPanel>
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-soft text-primary-strong">
                <Library className="h-4 w-4" aria-hidden />
              </span>
              <div>
                <h2 className="font-extrabold">سوالی در این فیلتر نیست</h2>
                <p className="mt-1 text-sm leading-7 text-muted-fg">
                  سوال جدید بسازید یا فیلتر را عوض کنید. بانک رسمی برای ساخت آزمون همهٔ نقش‌ها در دسترس است.
                </p>
              </div>
            </div>
          </DashboardPanel>
        ) : (
          items.map((item) => (
            <DashboardPanel key={item.id} padding="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-muted-fg">
                    {TYPE_LABELS[item.type]} · {DIFFICULTY_LABELS[item.difficulty]} · پایه{" "}
                    {item.grade} ·{" "}
                    {isSubjectId(item.subject)
                      ? getSubjectLabel(item.subject)
                      : item.subject}{" "}
                    · {item.topic}
                  </p>
                  <p className="mt-1 text-sm leading-7">{item.stem}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge>{VISIBILITY_LABELS[item.visibility]}</Badge>
                    {!item.isActive ? <Badge tone="warn">غیرفعال</Badge> : null}
                    {item.canEdit ? <Badge tone="ok">قابل ویرایش</Badge> : (
                      <Badge>فقط مشاهده</Badge>
                    )}
                  </div>
                </div>
                <Link
                  href={`/question-bank/${item.id}`}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-bold"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                  {item.canEdit ? "ویرایش" : "مشاهده"}
                </Link>
              </div>
            </DashboardPanel>
          ))
        )}
      </div>

      {pageCount > 1 ? (
        <div className="mt-4 flex items-center justify-center gap-2">
          <button
            type="button"
            className="min-h-11 rounded-xl border border-border px-3 text-sm font-bold disabled:opacity-40"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            قبلی
          </button>
          <span className="text-sm font-bold text-muted-fg">
            {toFaDigits(page)} از {toFaDigits(pageCount)}
          </span>
          <button
            type="button"
            className="min-h-11 rounded-xl border border-border px-3 text-sm font-bold disabled:opacity-40"
            disabled={page >= pageCount}
            onClick={() => setPage((p) => p + 1)}
          >
            بعدی
          </button>
        </div>
      ) : null}
    </DashboardPage>
  );
}

function Badge({
  children,
  tone = "default",
}: {
  children: string;
  tone?: "default" | "ok" | "warn";
}) {
  const cls =
    tone === "ok"
      ? "border-primary/30 bg-soft text-primary-strong"
      : tone === "warn"
        ? "border-warning/40 bg-warning-soft text-warning-deep"
        : "border-border bg-soft/50 text-muted-fg";
  return (
    <span className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${cls}`}>
      {children}
    </span>
  );
}
