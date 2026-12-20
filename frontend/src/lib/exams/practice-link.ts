export type PracticeChatLinkInput = {
  topic: string;
  subject?: string | null;
};

/**
 * Link from a weak exam topic to the tutor chat (#213).
 *
 * The exam result payload carries no subject, so callers omit it and the chat
 * falls back to the student's first subject - math is never forced. When a
 * subject is available it is forwarded as-is, and the topic rides along as a
 * `topic` param next to the prefilled prompt.
 */
export function buildPracticeChatHref({
  topic,
  subject,
}: PracticeChatLinkInput): string {
  const params = new URLSearchParams();
  const normalizedSubject = subject?.trim();
  if (normalizedSubject) {
    params.set("subject", normalizedSubject);
  }
  params.set("topic", topic);
  params.set("prompt", `تمرینی درباره ${topic} به من بده.`);
  return `/chat?${params.toString()}`;
}
