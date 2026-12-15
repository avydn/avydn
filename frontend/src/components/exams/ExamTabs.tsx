"use client";

export type ExamTab = "mine" | "take" | "analytics";

const TABS: Array<{ id: ExamTab; label: string }> = [
  { id: "mine", label: "آزمون‌های من" },
  { id: "take", label: "شرکت در آزمون" },
  { id: "analytics", label: "تحلیل" },
];

export function ExamTabs({
  active,
  onChange,
}: {
  active: ExamTab;
  onChange: (tab: ExamTab) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="بخش‌های آزمون"
      className="mt-4 flex flex-wrap gap-2"
    >
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          onClick={() => onChange(tab.id)}
          className={`min-h-10 rounded-xl border px-4 text-sm font-bold transition-colors ${
            active === tab.id
              ? "border-primary bg-primary/10 text-primary-deep"
              : "border-border text-muted-fg hover:text-foreground"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
