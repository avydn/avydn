"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { SUBJECTS, type SubjectId } from "@/lib/auth/types";
import { getSubjectLabel } from "@/lib/curriculum";
import { toFaDigits } from "@/lib/calendar/jalali";
import { listTasks } from "@/lib/api/tasks";
import type { Task } from "@/lib/tasks/types";
import {
  createStudySession,
  deleteStudySession,
  getStudyStats,
  listStudySessions,
  updateStudySession,
  updateStudyTarget,
} from "@/lib/api/study";
import {
  StudyError,
  type CreateStudySessionInput,
  type StudyRange,
  type StudySession,
  type StudySessionList,
  type StudyStats,
} from "@/lib/study/types";
import { FormError } from "@/components/auth/FormFields";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  DashboardPage,
  DashboardSkeleton,
  PageHero,
} from "@/components/dashboard/ui";
import { SessionForm, type SessionPrefill } from "./SessionForm";
import { SessionList } from "./SessionList";
import { StudyStats as StudyStatsPanel } from "./StudyStats";
import { StudyTimer } from "./StudyTimer";
import { useStudyTimerStore } from "@/stores/study-timer-store";
import { applyLatestResponse } from "@/lib/study/reload";

function messageOf(error: unknown, fallback: string): string {
  return error instanceof StudyError ? error.message : fallback;
}

export function StudyWorkspace() {
  const { user } = useAuth();
  const [range, setRange] = useState<StudyRange>("week");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [page, setPage] = useState(1);
  const [stats, setStats] = useState<StudyStats | null>(null);
  const [list, setList] = useState<StudySessionList | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StudySession | null>(null);
  const [prefill, setPrefill] = useState<SessionPrefill | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingTarget, setSavingTarget] = useState(false);
  const [pendingDeleteSession, setPendingDeleteSession] =
    useState<StudySession | null>(null);
  const [deletingSession, setDeletingSession] = useState(false);
  const [discardPrompt, setDiscardPrompt] = useState<
    "form" | "timer" | null
  >(null);

  // Latest reload wins: a response for a superseded range/page/filter must
  // not overwrite the newer one (#249).
  const requestRef = useRef(0);

  const reload = useCallback(async (silent = false) => {
    const seq = ++requestRef.current;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    await applyLatestResponse(
      seq,
      () => requestRef.current,
      Promise.all([
        getStudyStats(range),
        listStudySessions({ page, subject: subjectFilter || undefined }),
        listTasks(),
      ]),
      ([nextStats, nextList, nextTasks]) => {
        setStats(nextStats);
        setList(nextList);
        setTasks(nextTasks.items);
      },
    );
  }, [range, page, subjectFilter]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.resolve()
      .then(() => reload())
      .catch((err: unknown) => {
        if (!cancelled) setError(messageOf(err, "بارگذاری مطالعه ناموفق بود. دوباره تلاش کنید."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      // Invalidate the in-flight reload so it cannot write state after
      // unmount (or after the range/page/filter changed).
      requestRef.current += 1;
    };
  }, [user, reload]);

  async function submitForm(input: CreateStudySessionInput) {
    setSubmitting(true);
    setFormError(null);
    try {
      if (editing) {
        await updateStudySession(editing.id, input);
        setNotice("جلسه مطالعه بهروزرسانی شد.");
      } else {
        const result = await createStudySession(input);
        setNotice(
          result.overlapWarning
            ? "جلسه ثبت شد، اما با جلسه دیگری همپوشانی دارد."
            : "جلسه مطالعه ثبت شد.",
        );
      }
      setFormOpen(false);
      setEditing(null);
      setPrefill(null);
      // Only a form prefilled from the timer owns the measured time; saving a
      // manual session or an edit must not reset a timer that is still going.
      if (prefill) useStudyTimerStore.getState().clear();
      await reload(true);
    } catch (err) {
      setFormError(messageOf(err, "ذخیره جلسه ناموفق بود. دوباره تلاش کنید."));
    } finally {
      setSubmitting(false);
    }
  }

  function requestRemove(session: StudySession) {
    setPendingDeleteSession(session);
  }

  async function confirmRemove() {
    if (!pendingDeleteSession || deletingSession) return;
    const session = pendingDeleteSession;
    setDeletingSession(true);
    try {
      await deleteStudySession(session.id);
      setPendingDeleteSession(null);
      setNotice("جلسه مطالعه حذف شد.");
      await reload(true);
    } catch (err) {
      setError(messageOf(err, "حذف جلسه ناموفق بود. دوباره تلاش کنید."));
      setPendingDeleteSession(null);
    } finally {
      setDeletingSession(false);
    }
  }

  async function changeTarget(minutes: number) {
    setSavingTarget(true);
    try {
      await updateStudyTarget(minutes);
      setStats(await getStudyStats(range));
      setNotice("هدف هفتگی ذخیره شد.");
    } finally {
      setSavingTarget(false);
    }
  }

  function discardMeasurement() {
    setPrefill(null);
    useStudyTimerStore.getState().discard();
  }

  function openNew() {
    setEditing(null);
    setPrefill(null);
    setFormError(null);
    setFormOpen(true);
  }

  if (!user) return null;

  const subjects = user.profile.subjects.length
    ? SUBJECTS.filter((item) =>
        (user.profile.subjects as string[]).includes(item.id),
      )
    : SUBJECTS;

  return (
    <DashboardPage>
      <PageHero
        kicker="مطالعه"
        title="زمان مطالعه من"
        description="جلسات مطالعه را ثبت کنید، روند هفتگی و ماهانه خود را ببینید و هدفگذاری کنید."
        action={
          <button
            type="button"
            className="btn-primary btn-compact w-full sm:w-auto"
            onClick={openNew}
          >
            <Plus className="h-4 w-4" aria-hidden />
            جلسه جدید
          </button>
        }
      />

      {notice ? (
        <p role="status" className="mt-3 text-sm font-bold text-primary-deep">
          {notice}
        </p>
      ) : null}
      {error ? (
        <div className="mt-3">
          <div className="space-y-2">
            <FormError message={error} />
            <button
              type="button"
              className="btn-secondary btn-compact"
              onClick={() => {
                reload()
                  .catch((err: unknown) =>
                    setError(messageOf(err, "بارگذاری مطالعه ناموفق بود. دوباره تلاش کنید.")),
                  )
                  .finally(() => setLoading(false));
              }}
            >
              تلاش دوباره
            </button>
          </div>
        </div>
      ) : null}

      {prefill && !formOpen ? (
        <div
          role="status"
          className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-soft/40 px-3 py-2"
        >
          <p className="text-sm font-bold">
            نتیجهٔ زمان‌سنج ({toFaDigits(prefill.durationMinutes ?? 0)} دقیقه)
            هنوز ثبت نشده است.
          </p>
          <button
            type="button"
            className="btn-primary btn-compact"
            onClick={() => {
              setEditing(null);
              setFormError(null);
              setFormOpen(true);
            }}
          >
            ثبت جلسه
          </button>
          <button
            type="button"
            className="btn-secondary btn-compact"
            onClick={() => setDiscardPrompt("timer")}
          >
            دور انداختن
          </button>
        </div>
      ) : null}

      {loading && !stats ? <DashboardSkeleton label="در حال بارگذاری مطالعه" /> : null}

      {!loading && stats ? (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="inline-flex gap-2 rounded-xl border border-border bg-surface p-1">
              {(["week", "month"] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`min-h-11 cursor-pointer rounded-lg px-3 text-sm font-bold ${range === item ? "bg-soft text-primary-strong" : "text-muted-fg"}`}
                  onClick={() => {
                    setPage(1);
                    setRange(item);
                  }}
                >
                  {item === "week" ? "هفتگی" : "ماهانه"}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <span className="font-semibold text-muted-fg">درس</span>
              <select
                className="field-control min-h-11 w-44"
                value={subjectFilter}
                onChange={(event) => {
                  setPage(1);
                  setSubjectFilter(event.target.value);
                }}
              >
                <option value="">همه درس‌ها</option>
                {subjects.map((item) => (
                  <option key={item.id} value={item.id}>
                    {getSubjectLabel(item.id as SubjectId)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <StudyTimer
                user={user}
                onStop={(result) => {
                  setPrefill({
                    ...result,
                    source: "timer",
                  });
                  setEditing(null);
                  setFormError(null);
                  setFormOpen(true);
                }}
                onResume={() => setPrefill(null)}
                onDiscard={() => {
                  const timer = useStudyTimerStore.getState();
                  // A frozen measurement can outlive the prefill (reload,
                  // editing another session); never discard it silently.
                  if (prefill || timer.endedAt) {
                    setDiscardPrompt("timer");
                    return;
                  }
                  timer.discard();
                }}
              />
            </div>
            <div className="min-w-0 lg:col-span-7">
              <div className="h-full rounded-2xl border border-dashed border-border/70 bg-soft/20 p-4">
                <p className="text-sm font-bold">هدفم چیست؟</p>
                <p className="mt-1 text-xs leading-6 text-muted-fg">
                  با پایان زمانسنج، اطلاعات جلسه در فرم پر میشود و تنها پس از
                  تأیید شما ذخیره میشود.
                </p>
              </div>
            </div>
          </div>

          <StudyStatsPanel
            stats={stats}
            onTargetChange={changeTarget}
            savingTarget={savingTarget}
          />

          {list ? (
            <SessionList
              list={list}
              onEdit={(session) => {
                setEditing(session);
                setPrefill(null);
                setFormError(null);
                setFormOpen(true);
              }}
              onDelete={requestRemove}
              onPage={setPage}
            />
          ) : null}
        </>
      ) : null}

      {formOpen ? (
        <SessionForm
          user={user}
          tasks={tasks}
          initial={editing ?? prefill}
          submitting={submitting}
          error={formError}
          onClose={() => {
            if (prefill) {
              setDiscardPrompt("form");
              return;
            }
            setFormOpen(false);
            setEditing(null);
          }}
          onSubmit={submitForm}
        />
      ) : null}

      <ConfirmDialog
        open={pendingDeleteSession !== null}
        title="حذف جلسه مطالعه"
        description={
          pendingDeleteSession
            ? `جلسه مطالعه «${getSubjectLabel(pendingDeleteSession.subject as SubjectId)}${pendingDeleteSession.topic ? ` — ${pendingDeleteSession.topic}` : ""}» حذف شود؟ این عمل برگشت‌پذیر نیست.`
            : ""
        }
        confirmLabel="حذف جلسه مطالعه"
        busy={deletingSession}
        onConfirm={() => void confirmRemove()}
        onCancel={() => setPendingDeleteSession(null)}
      />

      <ConfirmDialog
        open={discardPrompt !== null}
        title="دور انداختن نتیجهٔ زمان‌سنج"
        description="جلسه ذخیره نشده است؛ دور انداخته شود؟"
        confirmLabel="دور انداختن"
        cancelLabel={
          discardPrompt === "form"
            ? "بستن فرم و نگه داشتن نتیجه"
            : "انصراف"
        }
        onConfirm={() => {
          discardMeasurement();
          if (discardPrompt === "form") {
            setFormOpen(false);
            setEditing(null);
          }
          setDiscardPrompt(null);
        }}
        onCancel={() => {
          if (discardPrompt === "form") {
            // Keep the measured result; only the form closes.
            setFormOpen(false);
            setEditing(null);
          }
          setDiscardPrompt(null);
        }}
      />
    </DashboardPage>
  );
}

