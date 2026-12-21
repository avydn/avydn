"use client";

import { useEffect, useMemo, useState } from "react";
import { Pause, Play, Square, Timer } from "lucide-react";
import { SUBJECTS, type SubjectId, type User } from "@/lib/auth/types";
import { toFaDigits } from "@/lib/calendar/jalali";
import { getSubjectLabel } from "@/lib/curriculum";
import {
  timerElapsedMs,
  useStudyTimerStore,
  type TimerResult,
} from "@/stores/study-timer-store";
import { DashboardPanel, PanelHeader } from "@/components/dashboard/ui";

function formatElapsed(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return toFaDigits(
    hours > 0
      ? `${hours}:${pad(minutes)}:${pad(rest)}`
      : `${pad(minutes)}:${pad(rest)}`,
  );
}

export function StudyTimer({
  user,
  onStop,
  onDiscard,
  onResume,
}: {
  user: User;
  onStop: (result: TimerResult) => void;
  /** Called when the kept measurement resumes; owners drop stale prefills. */
  onResume?: () => void;
  /**
   * Explicit «لغو». The owner decides whether a confirmation is needed first;
   * without one the timer is simply discarded.
   */
  onDiscard?: () => void;
}) {
  const [subject, setSubject] = useState<string>(user.profile.subjects[0] ?? "");
  const [now, setNow] = useState(() => Date.now());
  const [message, setMessage] = useState<string | null>(null);
  const {
    firstStartedAt,
    running,
    startedAt,
    accumulatedMs,
    subject: timerSubject,
    start,
    pause,
    resume,
    stop,
  } = useStudyTimerStore();

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  const elapsed = useMemo(
    () =>
      timerElapsedMs({ running, startedAt, accumulatedMs }, now),
    [running, startedAt, accumulatedMs, now],
  );

  const subjects = useMemo(() => {
    const allowed = user.profile.subjects;
    const ids = allowed.length > 0 ? allowed : SUBJECTS.map((item) => item.id);
    return SUBJECTS.filter((item) => ids.includes(item.id as SubjectId));
  }, [user.profile.subjects]);

  function handleStop() {
    const result = stop(new Date());
    if (!result) {
      setMessage(
        running
          ? "حداقل یک دقیقه باید ثبت شود؛ زمان‌سنج ادامه دارد."
          : "حداقل یک دقیقه باید ثبت شود؛ برای ثبت، زمان‌سنج را ادامه دهید.",
      );
      return;
    }
    setMessage(null);
    onStop(result);
  }

  return (
    <DashboardPanel className="h-full">
      <PanelHeader
        icon={Timer}
        title="زمانسنج مطالعه"
        description="زمان شما حتی پس از بارگذاری مجدد حفظ می‌شود."
      />
      <p
        className="my-5 text-center font-sans text-4xl font-extrabold tabular-nums tracking-tight text-primary-deep"
        role="timer"
        aria-label="زمان سپری‌شده"
      >
        {formatElapsed(elapsed)}
      </p>

      {firstStartedAt ? (
        <p className="mb-3 text-center text-xs text-muted-fg">
          {getSubjectLabel((timerSubject || subject) as SubjectId)}
        </p>
      ) : (
        <label className="mb-3 block">
          <span className="mb-1 block text-xs font-semibold text-muted-fg">درس</span>
          <select
            className="field-control"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          >
            {subjects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="flex flex-wrap gap-2">
        {!firstStartedAt ? (
          <button
            type="button"
            className="btn-primary btn-compact flex-1"
            disabled={!subject}
            onClick={() => {
              setMessage(null);
              start(subject);
            }}
          >
            <Play className="h-4 w-4" aria-hidden />
            شروع
          </button>
        ) : running ? (
          <button
            type="button"
            className="btn-secondary btn-compact flex-1"
            onClick={pause}
          >
            <Pause className="h-4 w-4" aria-hidden />
            توقف موقت
          </button>
        ) : (
          <button
            type="button"
            className="btn-primary btn-compact flex-1"
            onClick={() => {
              // Refresh the clock in the same render pass as `resume` so the
              // display cannot show a stale (pre-pause) `now` (#259).
              setNow(Date.now());
              resume();
              onResume?.();
            }}
          >
            <Play className="h-4 w-4" aria-hidden />
            ادامه
          </button>
        )}
        {firstStartedAt ? (
          <>
            <button
              type="button"
              className="btn-secondary btn-compact"
              onClick={handleStop}
            >
              <Square className="h-4 w-4" aria-hidden />
              پایان و ثبت
            </button>
            <button
              type="button"
              className="btn-secondary btn-compact"
              onClick={() => {
                setMessage(null);
                if (onDiscard) onDiscard();
                else useStudyTimerStore.getState().discard();
              }}
            >
              لغو
            </button>
          </>
        ) : null}
      </div>
      {message ? (
        <p role="alert" className="mt-3 text-xs font-bold text-danger">
          {message}
        </p>
      ) : null}
    </DashboardPanel>
  );
}
