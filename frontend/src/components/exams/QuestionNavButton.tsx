import { Check } from "lucide-react";
import { toFaDigits } from "@/lib/calendar/jalali";

/** Announces both the question number and its answer state, not just color (#210). */
export function questionNavLabel(index: number, answered: boolean): string {
  const number = toFaDigits(index + 1);
  return answered ? `سوال ${number}، پاسخ داده شده` : `سوال ${number}، بی‌پاسخ`;
}

interface QuestionNavButtonProps {
  index: number;
  answered: boolean;
  active: boolean;
  onSelect: () => void;
}

export function QuestionNavButton({
  index,
  answered,
  active,
  onSelect,
}: QuestionNavButtonProps) {
  return (
    <button
      type="button"
      aria-label={questionNavLabel(index, answered)}
      aria-current={active ? "true" : undefined}
      onClick={onSelect}
      className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg border text-xs font-bold ${
        active
          ? "border-primary-strong bg-primary-strong text-on-primary"
          : answered
            ? "border-success text-success"
            : "border-border text-muted-fg"
      }`}
    >
      {answered ? (
        <Check className="h-3.5 w-3.5" aria-hidden />
      ) : (
        toFaDigits(String(index + 1))
      )}
    </button>
  );
}
