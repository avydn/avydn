import { toFaDigits } from "../calendar/jalali";

export type SubmitConfirmationCopy = {
  answeredCount: number;
  unansweredCount: number;
  description: string;
};

/**
 * Copy for the manual-submit confirmation (#196). Submitting an attempt is
 * irreversible, so a manual click always confirms first - even when every
 * question is answered - and the dialog states how many answers are filled
 * and how many blanks will be graded as empty.
 */
export function submitConfirmationCopy(
  questionCount: number,
  unansweredCount: number,
): SubmitConfirmationCopy {
  const total = Math.max(0, questionCount);
  const unanswered = Math.min(Math.max(0, unansweredCount), total);
  const answered = total - unanswered;
  return {
    answeredCount: answered,
    unansweredCount: unanswered,
    description: `پاسخ‌داده: ${toFaDigits(answered)}، بی‌پاسخ: ${toFaDigits(unanswered)}. با ارسال آزمون، پاسخ‌های خالی ثبت می‌شوند و امکان تغییر پاسخ‌ها وجود ندارد.`,
  };
}
