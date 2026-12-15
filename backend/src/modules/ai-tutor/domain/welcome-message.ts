import { subjectLabel } from './subjects';

export function welcomeMessageContent(subject: string): string {
  const label = subjectLabel(subject);
  return [
    `سلام! من معلم هوشمند Novis هستم. امروز روی درس ${label} کار می‌کنیم (پوشش پایه‌های اول تا دوازدهم).`,
    '',
    'سوالت را بپرس؛ من قدم‌به‌قدم راهنمایی می‌کنم تا خودت به جواب برسی — نه اینکه جواب را یک‌جا بدهم.',
  ].join('\n');
}

export function titleFromMessage(content: string, subject: string): string {
  const trimmed = content.trim().replace(/\s+/g, ' ');
  const fallback = `گفتگوی ${subjectLabel(subject)}`;
  if (!trimmed) return fallback;
  return trimmed.length > 42 ? `${trimmed.slice(0, 42)}…` : trimmed;
}

export function defaultConversationTitle(subject: string): string {
  return `گفتگوی ${subjectLabel(subject)}`;
}

export function previewFromMessages(
  messages: Array<{
    role: string;
    content: string;
    attachments?: unknown[];
  }>,
): string {
  const lastUser = [...messages].reverse().find((item) => item.role === 'user');
  if (lastUser) {
    const caption = lastUser.content.trim();
    if (caption) return caption;
    if (lastUser.attachments && lastUser.attachments.length > 0) {
      return 'عکس تکلیف';
    }
    return caption;
  }
  const last = messages[messages.length - 1];
  return last?.content ?? '';
}
