export type CatalogTopic = {
  topic: string;
  suggestion: string;
  prompt: string;
};

const DEFAULT_TOPIC: CatalogTopic = {
  topic: 'مرور فصل کتاب',
  suggestion: 'یک فصل از کتاب درسی را با معلم هوشمند مرور کن.',
  prompt: 'یک فصل از کتاب درسی را قدم‌به‌قدم مرور کنیم.',
};

const TOPIC_BANK: Record<string, CatalogTopic[]> = {
  math: [
    {
      topic: 'معادله درجه دو',
      suggestion:
        '۳ تمرین از فصل معادلات را با معلم هوشمند حل کن و روی تشخیص دلتا تمرکز کن.',
      prompt:
        'می‌خوام معادله درجه دو را قدم‌به‌قدم مرور کنم؛ از تشخیص دلتا شروع کنیم.',
    },
    {
      topic: 'تابع خطی',
      suggestion: 'نمودار دو تابع خطی را مقایسه کن و شیب را با مثال عددی بساز.',
      prompt: 'درباره شیب تابع خطی سوال دارم؛ با یک مثال ساده راهنمایی‌ام کن.',
    },
    {
      topic: 'احتمال',
      suggestion: '۱۰ سوال کوتاه احتمال با فضای نمونه محدود تمرین کن.',
      prompt: 'احتمال را با فضای نمونه محدود برایم مرور کن.',
    },
  ],
  science: [
    {
      topic: 'سلول و اندامک‌ها',
      suggestion: 'تفاوت میتوکندری و کلروپلاست را با یک جدول کوچک بنویس.',
      prompt: 'تفاوت میتوکندری و کلروپلاست را قدم‌به‌قدم بگو، نه جواب آماده.',
    },
    {
      topic: 'نیرو و حرکت',
      suggestion: 'سه مثال روزمره از قانون دوم نیوتن پیدا کن و با معلم چک کن.',
      prompt: 'قانون دوم نیوتن را با مثال روزمره برام توضیح بده.',
    },
  ],
  physics: [
    {
      topic: 'حرکت یکنواخت',
      suggestion: 'فرمول‌های v و x را با یک مسئله ترکیبی مرور کن.',
      prompt: 'یک مسئله حرکت یکنواخت بده و قدم‌به‌قدم راهنمایی کن.',
    },
    {
      topic: 'کار و انرژی',
      suggestion: 'رابطه کار و انرژی جنبشی را با نمودار ساده بازبینی کن.',
      prompt: 'کار و انرژی جنبشی را با نمودار ساده مرور کنیم.',
    },
  ],
  chemistry: [
    {
      topic: 'جدول تناوبی',
      suggestion: 'گروه‌های اصلی را با ویژگی‌های مشترک مرور کن.',
      prompt: 'گروه‌های اصلی جدول تناوبی را با ویژگی‌ها مرور کنیم.',
    },
    {
      topic: 'واکنش‌ها',
      suggestion: 'دو واکنش جابه‌جایی را موازنه کن و دلیل ضرایب را بپرس.',
      prompt: 'موازنه واکنش جابه‌جایی را قدم‌به‌قدم یادم بده.',
    },
  ],
  persian: [
    {
      topic: 'آرایه‌های ادبی',
      suggestion: 'تشبیه و استعاره را در دو بیت مشخص تشخیص بده.',
      prompt: 'تفاوت تشبیه و استعاره را با مثال بیت بگو.',
    },
    {
      topic: 'دستور زبان',
      suggestion: 'نقش دستوری کلمات یک جمله را مشخص کن و با معلم چک کن.',
      prompt: 'نقش دستوری کلمات این جمله را قدم‌به‌قدم بررسی کنیم.',
    },
  ],
  arabic: [
    {
      topic: 'صرف فعل',
      suggestion: 'صرف فعل ماضی یک ریشه را کامل بنویس و اشتباهات رایج را بپرس.',
      prompt: 'صرف فعل ماضی را با یک ریشه تمرین کنیم.',
    },
    {
      topic: 'ترجمه جمله',
      suggestion: 'پنج جمله کوتاه را ترجمه کن و ساختار جمله را مقایسه کن.',
      prompt: 'ترجمه چند جمله کوتاه عربی را با هم تمرین کنیم.',
    },
  ],
  english: [
    {
      topic: 'Present Perfect',
      suggestion: '۸ جمله با since/for بساز و زمان فعل را چک کن.',
      prompt: 'Present Perfect را با since و for قدم‌به‌قدم تمرین کنیم.',
    },
    {
      topic: 'Vocabulary — School',
      suggestion: '۱۵ واژه مرتبط با مدرسه را در جمله به‌کار ببر.',
      prompt: 'واژه‌های مرتبط با مدرسه را در جمله تمرین کنیم.',
    },
  ],
};

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function topicsForSubject(subject: string): string[] {
  return (TOPIC_BANK[subject] ?? [DEFAULT_TOPIC]).map((item) => item.topic);
}

export function resolveTopic(subject: string, title: string): CatalogTopic {
  const haystack = normalize(title);
  const catalog = TOPIC_BANK[subject] ?? [];
  const matched = catalog.find((item) => {
    const needle = normalize(item.topic);
    return haystack.includes(needle) || needle.includes(haystack);
  });
  if (matched) return matched;

  const trimmed = title.trim() || DEFAULT_TOPIC.topic;
  return {
    topic: trimmed.length > 42 ? `${trimmed.slice(0, 42)}…` : trimmed,
    suggestion: `یک مرور کوتاه روی «${trimmed}» با معلم هوشمند.`,
    prompt: `درباره «${trimmed}» قدم‌به‌قدم راهنمایی می‌خواهم.`,
  };
}

export function topicId(subject: string, topic: string): string {
  const slug = topic
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return `topic_${subject}_${slug || 'general'}`;
}
