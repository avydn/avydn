"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarCheck, Sparkles } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import {
  applyStudyPlan,
  deleteStudyPlan,
  generateStudyPlan,
  getStudyPlan,
  listStudyPlans,
  updateStudyPlan,
} from "@/lib/api/planner";
import {
  PlannerError,
  type GeneratePlanInput,
  type GeneratedStudyPlan,
  type PlanItemInput,
  type StudyPlan,
} from "@/lib/planner/types";
import { runApplyFlow } from "@/lib/planner/apply-flow";
import { planEditState } from "@/lib/planner/edit-state";
import { formatFaDate, toFaDigits } from "@/lib/calendar/jalali";
import { currentWeekStart, weekDays } from "@/lib/planner/week";
import {
  DashboardPage,
  DashboardPanel,
  PageHero,
  PanelHeader,
} from "@/components/dashboard/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorState } from "@/components/ui/ErrorState";
import { PlanDraftTable } from "./PlanDraftTable";
import { PlanForm } from "./PlanForm";
import { PlanStatus } from "./PlanStatus";

const GENERATE_STEPS = [
  "تحلیل نقاط ضعف",
  "بررسی ظرفیت",
  "چیدن برنامه هفته",
];

function messageOf(error: unknown, fallback: string): string {
  return error instanceof PlannerError ? error.message : fallback;
}

export function PlannerWorkspace() {
  const { user } = useAuth();
  const [plans, setPlans] = useState<StudyPlan[]>([]);
  const [draft, setDraft] = useState<GeneratedStudyPlan | null>(null);
  const [items, setItems] = useState<PlanItemInput[]>([]);
  const [form, setForm] = useState<GeneratePlanInput>({
    weekStart: currentWeekStart(),
    dailyMinutes: 60,
    daysOff: [],
    focusSubjects: [],
    preferences: { examSoon: false, includeReview: true },
  });
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [applyConfirmOpen, setApplyConfirmOpen] = useState(false);
  const [pendingDeletePlan, setPendingDeletePlan] =
    useState<StudyPlan | null>(null);
  const [deletingPlan, setDeletingPlan] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Re-entry guard for applying: a second call is a no-op until the first
  // settles, independently of the buttons' disabled state (#46).
  const applyingRef = useRef(false);

  const reload = useCallback(async () => {
    setPlans(await listStudyPlans());
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.resolve()
      .then(() => reload())
      .catch((err: unknown) => {
        if (!cancelled) setError(messageOf(err, "بارگذاری برنامه‌ها ناموفق بود. دوباره تلاش کنید."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, reload, reloadKey]);

  async function generate() {
    setGenerating(true);
    setError(null);
    setNotice(null);
    setStep(0);
    const timer = setInterval(() => setStep((current) => Math.min(current + 1, GENERATE_STEPS.length - 1)), 700);
    try {
      const result = await generateStudyPlan(form);
      setDraft(result);
      setItems(
        result.items.map((item) => ({
          id: item.id,
          day: item.day,
          subject: item.subject,
          topic: item.topic,
          title: item.title,
          durationMinutes: item.durationMinutes,
          kind: item.kind,
          sortOrder: item.sortOrder,
        })),
      );
      setNotice(
        result.fallback
          ? "برنامه پیشنهادی ساخته نشد؛ برنامه پایه برایتان آماده شد."
          : "برنامه پیشنهادی آماده است. پیش از اعمال می‌توانید آن را ویرایش کنید.",
      );
      await reload();
    } catch (err) {
      setError(messageOf(err, "ساخت برنامه ناموفق بود. دوباره تلاش کنید."));
    } finally {
      clearInterval(timer);
      setGenerating(false);
    }
  }

  async function saveDraft() {
    if (!draft || draft.status !== "draft") return;
    setSaving(true);
    setError(null);
    try {
      const updated = await updateStudyPlan(draft.id, { items });
      setDraft({ ...draft, ...updated });
      setNotice("تغییرات پیشنویس ذخیره شد.");
    } catch (err) {
      setError(messageOf(err, "ذخیره پیشنویس ناموفق بود. دوباره تلاش کنید."));
    } finally {
      setSaving(false);
    }
  }

  function requestApply() {
    if (!draft || draft.status !== "draft") return;
    setApplyConfirmOpen(true);
  }

  async function confirmApply() {
    if (!draft || draft.status !== "draft" || saving) return;
    await runApplyFlow({
      applyingRef,
      saveDraft: saveDraftSilently,
      applyPlan: () => applyStudyPlan(draft.id),
      reload,
      onStart: () => {
        setSaving(true);
        setError(null);
      },
      onApplied: (applied) => {
        setDraft({ ...draft, ...applied });
        setNotice("برنامه اعمال شد و تسک‌ها ساخته شدند.");
      },
      onError: setError,
      onSettled: () => {
        setSaving(false);
        setApplyConfirmOpen(false);
      },
    });
  }

  async function saveDraftSilently() {
    if (!draft) return;
    const updated = await updateStudyPlan(draft.id, { items });
    setDraft({ ...draft, ...updated });
  }

  async function open(plan: StudyPlan) {
    setError(null);
    try {
      const full = await getStudyPlan(plan.id);
      setDraft({ ...full, fallback: false });
      setItems(
        full.items.map((item) => ({
          id: item.id,
          day: item.day,
          subject: item.subject,
          topic: item.topic,
          title: item.title,
          durationMinutes: item.durationMinutes,
          kind: item.kind,
          sortOrder: item.sortOrder,
        })),
      );
    } catch (err) {
      setError(messageOf(err, "برنامه پیدا نشد."));
    }
  }

  function requestRemove(plan: StudyPlan) {
    setPendingDeletePlan(plan);
  }

  async function confirmRemove() {
    if (!pendingDeletePlan || deletingPlan) return;
    const plan = pendingDeletePlan;
    setDeletingPlan(true);
    try {
      await deleteStudyPlan(plan.id);
      setPendingDeletePlan(null);
      if (draft?.id === plan.id) setDraft(null);
      await reload();
    } catch (err) {
      setError(messageOf(err, "حذف برنامه ناموفق بود. دوباره تلاش کنید."));
      setPendingDeletePlan(null);
    } finally {
      setDeletingPlan(false);
    }
  }

  const weekStart = draft?.weekStart ?? form.weekStart ?? currentWeekStart();
  const perDayLimit = form.dailyMinutes ?? 60;
  // Only drafts have a save path; applied/archived plans are read-only (#202).
  const editState = draft ? planEditState(draft.status) : null;
  const overCapacity = weekDays(weekStart).some(
    (day) =>
      items
        .filter((item) => item.day === day)
        .reduce((sum, item) => sum + item.durationMinutes, 0) > perDayLimit,
  );

  return (
    <DashboardPage>
      <PageHero
        kicker="دستیار تحصیلی"
        title="برنامه‌ریزی مطالعه"
        description="برنامه پیشنهادی بر اساس آزمون‌ها، مطالعه ثبتشده و ظرفیت شماست. هیچ تسکی پیش از تأیید شما ساخته نمیشود."
        action={
          <Link href="/home" className="btn-secondary btn-compact">
            بازگشت به خانه
          </Link>
        }
      />

      {error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setError(null);
            setReloadKey((key) => key + 1);
          }}
          className="mt-4"
        />
      ) : null}
      {notice ? (
        <p role="status" className="mt-4 text-sm text-primary-deep">
          {notice}
        </p>
      ) : null}

      <div className="mt-5 grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <DashboardPanel>
          <PanelHeader title="تنظیمات هفته" icon={Sparkles} />
          <PlanForm
            value={form}
            onChange={setForm}
            onSubmit={() => void generate()}
            generating={generating}
            user={user}
          />
          {generating ? (
            <p role="status" className="mt-3 text-xs text-muted-fg">
              {GENERATE_STEPS[step]}…
            </p>
          ) : null}
        </DashboardPanel>

        <DashboardPanel>
          <PanelHeader
            title={
              draft
                ? editState?.canEdit
                  ? "پیش‌نویس هفته"
                  : "برنامه هفته"
                : "برنامه‌ای ساخته نشده"
            }
            icon={CalendarCheck}
            action={
              draft && editState?.canEdit ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void saveDraft()}
                    className="btn-secondary btn-compact disabled:opacity-60"
                  >
                    ذخیره تغییرات
                  </button>
                  <button
                    type="button"
                    disabled={saving || overCapacity}
                    onClick={requestApply}
                    className="btn-primary btn-compact disabled:opacity-60"
                  >
                    اعمال و ساخت تسک
                  </button>
                </div>
              ) : null
            }
          />
          {overCapacity && editState?.canEdit ? (
            <p role="alert" className="mb-3 text-xs text-danger">
              مجموع زمان یک روز از ظرفیت تعیینشده تجاوز کرد. لطفاً زمان‌ها را کاهش دهید.
            </p>
          ) : null}
          {!draft ? (
            <p className="text-sm text-muted-fg">
              هنوز برنامه‌ای ساخته نشده است. تنظیمات هفته را پر کنید و «ساخت برنامه پیشنهادی» را بزنید.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl bg-soft/40 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-extrabold">{draft.title}</p>
                  <PlanStatus status={draft.status} />
                </div>
                <p className="mt-1 text-xs text-muted-fg">
                  هفته از {formatFaDate(draft.weekStart)}
                </p>
                {draft.rationale ? (
                  <details className="mt-2 text-xs">
                    <summary className="cursor-pointer font-bold text-primary-deep">
                      چرا این برنامه؟
                    </summary>
                    <p className="mt-1 leading-6">{draft.rationale}</p>
                  </details>
                ) : null}
              </div>
              <PlanDraftTable
                items={items}
                weekStart={weekStart}
                dailyMinutes={perDayLimit}
                onChange={setItems}
                readOnly={editState?.readOnly ?? false}
                readOnlyMessage={editState?.message ?? null}
              />
            </div>
          )}
        </DashboardPanel>
      </div>

      <DashboardPanel className="mt-4">
        <PanelHeader title="برنامه‌های من" icon={CalendarCheck} />
        {loading ? (
          <div className="h-16 animate-pulse rounded-xl bg-soft/40" role="status" />
        ) : plans.length === 0 ? (
          <p className="text-sm text-muted-fg">
            برنامه ذخیره‌شده‌ای وجود ندارد. یک برنامه پیشنهادی بسازید.
          </p>
        ) : (
          <ul className="divide-y divide-border/60">
            {plans.map((plan) => (
              <li key={plan.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{plan.title}</p>
                  <p className="text-xs text-muted-fg">
                    <span>{formatFaDate(plan.weekStart)}</span> · {toFaDigits(plan.items.length)} آیتم
                  </p>
                </div>
                <PlanStatus status={plan.status} />
                <button
                  type="button"
                  onClick={() => void open(plan)}
                  className="min-h-11 rounded-xl px-3 text-xs font-bold"
                >
                  باز کردن
                </button>
                {plan.status !== "active" ? (
                  <button
                    type="button"
                    onClick={() => requestRemove(plan)}
                    className="min-h-11 rounded-xl px-3 text-xs font-bold text-danger"
                  >
                    حذف
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </DashboardPanel>

      <ConfirmDialog
        open={applyConfirmOpen}
        title="اعمال برنامه"
        description={
          draft
            ? `برنامه «${draft.title}» اعمال شود و ${toFaDigits(items.length)} تسک ساخته شود؟ پس از اعمال، این تسک‌ها در فهرست تسک‌های شما ساخته می‌شوند.`
            : ""
        }
        confirmLabel="اعمال برنامه"
        tone="primary"
        busy={saving}
        onConfirm={() => void confirmApply()}
        onCancel={() => setApplyConfirmOpen(false)}
      />
      <ConfirmDialog
        open={pendingDeletePlan !== null}
        title="حذف برنامه"
        description={
          pendingDeletePlan
            ? `برنامه «${pendingDeletePlan.title}» حذف شود؟ این عمل برگشت‌پذیر نیست.`
            : ""
        }
        confirmLabel="حذف برنامه"
        busy={deletingPlan}
        onConfirm={() => void confirmRemove()}
        onCancel={() => setPendingDeletePlan(null)}
      />
    </DashboardPage>
  );
}
