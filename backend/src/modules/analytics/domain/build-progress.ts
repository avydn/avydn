import type {
  ProgressConversationRecord,
  QuestionEventRecord,
} from '../../ai-tutor/infrastructure/persistence/conversation.repository';
import { subjectLabel } from '../../ai-tutor/domain/subjects';
import {
  addDayKey,
  diffDayKeys,
  formatRelativeFa,
  inDayRange,
  lastNWeeks,
  streakDays,
  tehranDayKey,
} from './calendar';
import {
  BASELINE_SCORE,
  meanScore,
  peerAverage,
  studyDurationMinutes,
  subjectScore,
  topicMastery,
} from './progress-score';
import { resolveTopic, topicId } from './topic-catalog';

const DEFAULT_SUBJECTS = ['math', 'science', 'persian'];
const SUBJECT_WINDOW_DAYS = 28;

export type SubjectScoreView = {
  subject: string;
  score: number;
  peerAverage: number;
};

export type WeeklyPointView = {
  weekLabel: string;
  score: number;
  peerAverage: number;
};

export type TopicMasteryView = {
  id: string;
  subject: string;
  topic: string;
  mastery: number;
  trend: 'up' | 'down' | 'flat';
  suggestion: string;
  chatPrompt: string;
};

export type StudyFocusView = {
  id: string;
  subject: string;
  title: string;
  durationMinutes: number;
  reason: string;
};

export type ActivityItemView = {
  id: string;
  type: 'chat';
  title: string;
  subject?: string;
  at: string;
  href?: string;
};

export type ParentAlertView = {
  id: string;
  severity: 'info' | 'attention' | 'urgent';
  title: string;
  body: string;
  subject?: string;
  at: string;
};

export type WeeklyReportView = {
  weekLabel: string;
  summary: string;
  highlights: string[];
  focusAreas: string[];
  fileName: string;
};

export type CheckInQuestionView = {
  id: string;
  question: string;
  hint: string;
  relatedSubject?: string;
};

/**
 * Additive phase-2 signal. Existing chat-derived score fields keep their
 * meaning; clients that only use chat data are unaffected.
 */
export type ExamPerformanceSignal = {
  attempts: number;
  averagePercent: number | null;
  lastScore: number | null;
  topicAccuracy: Array<{
    topic: string;
    correctRate: number;
    answered: number;
  }>;
};

export type ProgressDashboard = {
  studentId: string;
  grade: number | null;
  fullName: string;
  inviteCode: string;
  streakDays: number;
  questionsThisWeek: number;
  overallScore: number;
  peerOverallAverage: number;
  weeklyDelta: number;
  subjectScores: SubjectScoreView[];
  weeklyTrend: WeeklyPointView[];
  weakTopics: TopicMasteryView[];
  strongTopics: TopicMasteryView[];
  studyPlan: StudyFocusView[];
  recentActivity: ActivityItemView[];
  alerts: ParentAlertView[];
  weeklyReport: WeeklyReportView;
  checkInQuestions: CheckInQuestionView[];
  examPerformance: ExamPerformanceSignal;
  generatedAt: string;
};

export type BuildProgressInput = {
  studentId: string;
  fullName: string | null;
  grade: number | null;
  inviteCode: string | null;
  subjects: string[];
  conversations: ProgressConversationRecord[];
  studentEvents: QuestionEventRecord[];
  peerEventsByStudent: Map<string, QuestionEventRecord[]>;
  cohortSize: number;
  now?: Date;
  examPerformance?: ExamPerformanceSignal;
};

function pickSubjects(subjects: string[]): string[] {
  return subjects.length > 0 ? subjects : DEFAULT_SUBJECTS;
}

function eventsInRange(
  events: QuestionEventRecord[],
  start: string,
  end: string,
  subject?: string,
): QuestionEventRecord[] {
  return events.filter((event) => {
    if (subject && event.subject !== subject) return false;
    return inDayRange(tehranDayKey(event.createdAt), start, end);
  });
}

function scoreFromEvents(
  events: QuestionEventRecord[],
  subject: string,
  start: string,
  end: string,
  recencyToday: string,
): number {
  const windowEvents = eventsInRange(events, start, end, subject);
  const questions = windowEvents.length;
  const activeDays = new Set(
    windowEvents.map((event) => tehranDayKey(event.createdAt)),
  ).size;
  const last = windowEvents[windowEvents.length - 1];
  const daysSinceLast = last
    ? diffDayKeys(tehranDayKey(last.createdAt), recencyToday)
    : null;
  return subjectScore(questions, activeDays, daysSinceLast);
}

function overallFromEvents(
  events: QuestionEventRecord[],
  subjects: string[],
  start: string,
  end: string,
  recencyToday: string,
): number {
  return meanScore(
    subjects.map((subject) =>
      scoreFromEvents(events, subject, start, end, recencyToday),
    ),
    BASELINE_SCORE,
  );
}

function trendForTopic(
  events: QuestionEventRecord[],
  conversationIds: Set<string>,
  today: string,
): 'up' | 'down' | 'flat' {
  const lastStart = addDayKey(today, -13);
  const prevStart = addDayKey(today, -27);
  const prevEnd = addDayKey(today, -14);
  const lastCount = events.filter(
    (event) =>
      conversationIds.has(event.conversationId) &&
      inDayRange(tehranDayKey(event.createdAt), lastStart, today),
  ).length;
  const prevCount = events.filter(
    (event) =>
      conversationIds.has(event.conversationId) &&
      inDayRange(tehranDayKey(event.createdAt), prevStart, prevEnd),
  ).length;
  if (lastCount > prevCount * 1.1 || (prevCount === 0 && lastCount > 0)) {
    return 'up';
  }
  if (prevCount > 0 && lastCount < prevCount * 0.9) return 'down';
  return 'flat';
}

function buildTopics(
  conversations: ProgressConversationRecord[],
  events: QuestionEventRecord[],
  today: string,
): TopicMasteryView[] {
  const groups = new Map<
    string,
    {
      subject: string;
      catalog: ReturnType<typeof resolveTopic>;
      conversations: ProgressConversationRecord[];
    }
  >();

  for (const conversation of conversations) {
    if (conversation.userMessageCount <= 0) continue;
    const catalog = resolveTopic(conversation.subject, conversation.title);
    const id = topicId(conversation.subject, catalog.topic);
    const existing = groups.get(id);
    if (existing) {
      existing.conversations.push(conversation);
    } else {
      groups.set(id, {
        subject: conversation.subject,
        catalog,
        conversations: [conversation],
      });
    }
  }

  return [...groups.entries()].map(([id, group]) => {
    const userQuestions = group.conversations.reduce(
      (sum, item) => sum + item.userMessageCount,
      0,
    );
    const assistantReplies = group.conversations.reduce(
      (sum, item) => sum + item.assistantMessageCount,
      0,
    );
    const conversationIds = new Set(group.conversations.map((item) => item.id));
    return {
      id,
      subject: group.subject,
      topic: group.catalog.topic,
      mastery: topicMastery(
        userQuestions,
        assistantReplies,
        group.conversations.length,
      ),
      trend: trendForTopic(events, conversationIds, today),
      suggestion: group.catalog.suggestion,
      chatPrompt: group.catalog.prompt,
    };
  });
}

function buildStudyPlan(weak: TopicMasteryView[]): StudyFocusView[] {
  return weak.slice(0, 3).map((topic) => ({
    id: `focus_${topic.id}`,
    subject: topic.subject,
    title: `تمرین ${topic.topic}`,
    durationMinutes: studyDurationMinutes(topic.mastery),
    reason: topic.suggestion,
  }));
}

function buildActivity(
  conversations: ProgressConversationRecord[],
  now: Date,
): ActivityItemView[] {
  return conversations
    .filter((item) => item.userMessageCount > 0)
    .slice(0, 4)
    .map((item) => ({
      id: `act_${item.id}`,
      type: 'chat' as const,
      title: item.title,
      subject: item.subject,
      at: formatRelativeFa(item.lastMessageAt, now),
      href: `/chat/${item.id}`,
    }));
}

function buildAlerts(
  childName: string,
  weak: TopicMasteryView[],
  weeklyDelta: number,
  questionsThisWeek: number,
): ParentAlertView[] {
  const alerts: ParentAlertView[] = [];
  weak
    .filter((topic) => topic.mastery < 40)
    .slice(0, 2)
    .forEach((topic, index) => {
      alerts.push({
        id: `alert_${topic.id}`,
        severity: topic.mastery < 30 ? 'urgent' : 'attention',
        title: `توجه به ${topic.topic}`,
        body: `${childName} در «${topic.topic}» (${subjectLabel(topic.subject)}) با تسلط ${topic.mastery}٪ نیاز به مرور دارد.`,
        subject: topic.subject,
        at: index === 0 ? 'امروز' : 'دیروز',
      });
    });

  if (questionsThisWeek === 0) {
    alerts.push({
      id: 'alert_quiet_week',
      severity: 'attention',
      title: 'این هفته سوالی ثبت نشده',
      body: `${childName} این هفته هنوز با معلم هوشمند کار نکرده. یک گفتگوی کوتاه کمک می‌کند روند حفظ شود.`,
      at: 'این هفته',
    });
  }

  if (weeklyDelta < 0) {
    alerts.push({
      id: 'alert_weekly_dip',
      severity: 'attention',
      title: 'کاهش جزئی در روند هفتگی',
      body: `نمره کلی ${childName} نسبت به شش هفته قبل ${Math.abs(weeklyDelta)} امتیاز کمتر شده.`,
      at: 'این هفته',
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: 'alert_ok',
      severity: 'info',
      title: 'وضعیت پایدار',
      body: `این هفته سیگنال اضطراری برای ${childName} ثبت نشده.`,
      at: 'همین الان',
    });
  }

  return alerts.slice(0, 3);
}

function buildCheckIns(weak: TopicMasteryView[]): CheckInQuestionView[] {
  const fromWeak = weak.slice(0, 2).map((topic) => ({
    id: `check_${topic.id}`,
    question: `امروز درباره «${topic.topic}» چه چیزی برایت روشن‌تر شد؟`,
    hint: `اگر جواب نامشخص بود، پیشنهاد کن ۱۰–۱۵ دقیقه با معلم هوشمند روی ${subjectLabel(topic.subject)} کار کند.`,
    relatedSubject: topic.subject,
  }));
  const extras: CheckInQuestionView[] = [
    {
      id: 'check_energy',
      question: 'امروز انرژی‌ات برای درس خواندن چطور بود؟',
      hint: 'اگر خستگی یا استرس شنیدی، برنامه مطالعه را کوتاه‌تر و واقع‌بینانه‌تر کن.',
    },
    {
      id: 'check_help',
      question: 'کجا بیشتر به کمک نیاز داشتی — کتاب، تمرین، یا توضیح؟',
      hint: 'اگر «توضیح» بود، یک جلسه کوتاه با معلم هوشمند پیشنهاد بده.',
    },
  ];
  return [...fromWeak, ...extras].slice(0, 4);
}

function fileSlug(studentId: string): string {
  return studentId.replace(/-/g, '').slice(0, 12) || 'student';
}

export function buildProgressDashboard(
  input: BuildProgressInput,
): ProgressDashboard {
  const now = input.now ?? new Date();
  const today = tehranDayKey(now);
  const subjects = pickSubjects(input.subjects);
  const windowStart = addDayKey(today, -(SUBJECT_WINDOW_DAYS - 1));
  const weeks = lastNWeeks(now, 6);
  const thisWeek = weeks[weeks.length - 1] ?? {
    start: today,
    end: today,
    label: 'این هفته',
  };
  const fullName = input.fullName?.trim() || 'دانش‌آموز';
  const firstName = fullName.split(' ')[0] ?? fullName;
  const peerLists = [...input.peerEventsByStudent.values()];

  const subjectScores = subjects.map((subject) => {
    const score = scoreFromEvents(
      input.studentEvents,
      subject,
      windowStart,
      today,
      today,
    );
    const peers = peerLists.map((events) =>
      scoreFromEvents(events, subject, windowStart, today, today),
    );
    return {
      subject,
      score,
      peerAverage: peerAverage(peers, input.cohortSize),
    };
  });

  const overallScore = meanScore(
    subjectScores.map((item) => item.score),
    BASELINE_SCORE,
  );
  const peerOverallAverage = meanScore(
    subjectScores.map((item) => item.peerAverage),
    peerAverage([], input.cohortSize),
  );

  const weeklyTrend = weeks.map((week) => {
    const score = overallFromEvents(
      input.studentEvents,
      subjects,
      week.start,
      week.end,
      week.end,
    );
    const peerScores = peerLists.map((events) =>
      overallFromEvents(events, subjects, week.start, week.end, week.end),
    );
    return {
      weekLabel: week.label,
      score,
      peerAverage: peerAverage(peerScores, input.cohortSize),
    };
  });

  const firstWeek = weeklyTrend[0]?.score ?? overallScore;
  const lastWeek = weeklyTrend[weeklyTrend.length - 1]?.score ?? overallScore;
  const weeklyDelta = lastWeek - firstWeek;
  const questionsThisWeek = eventsInRange(
    input.studentEvents,
    thisWeek.start,
    thisWeek.end,
  ).length;
  const activeDays = new Set(
    input.studentEvents.map((event) => tehranDayKey(event.createdAt)),
  );
  const topics = buildTopics(input.conversations, input.studentEvents, today);
  const sorted = [...topics].sort((a, b) => a.mastery - b.mastery);
  const weakTopics = sorted.slice(0, 4);
  const strongTopics = [...sorted].reverse().slice(0, 3);
  const hasActivity = input.conversations.some(
    (item) => item.userMessageCount > 0,
  );

  const weeklyReport: WeeklyReportView = {
    weekLabel: 'گزارش هفته جاری',
    summary: `${firstName} این هفته ${questionsThisWeek} سوال با معلم هوشمند داشته و نمره کلی ${overallScore} است (${
      overallScore >= peerOverallAverage
        ? `${overallScore - peerOverallAverage} امتیاز بالاتر از میانگین هم‌پایه`
        : `${peerOverallAverage - overallScore} امتیاز پایین‌تر از میانگین هم‌پایه`
    }).`,
    highlights: strongTopics
      .slice(0, 2)
      .map(
        (topic) =>
          `قوت در ${topic.topic} (${subjectLabel(topic.subject)}) — ${topic.mastery}٪`,
      ),
    focusAreas: weakTopics
      .slice(0, 2)
      .map(
        (topic) =>
          `تمرکز روی ${topic.topic} (${subjectLabel(topic.subject)}) — ${topic.mastery}٪`,
      ),
    fileName: `novis-weekly-${fileSlug(input.studentId)}.pdf`,
  };

  return {
    studentId: input.studentId,
    grade: input.grade,
    fullName,
    inviteCode: input.inviteCode ?? '—',
    streakDays: streakDays(activeDays, today),
    questionsThisWeek,
    overallScore,
    peerOverallAverage,
    weeklyDelta,
    subjectScores,
    weeklyTrend,
    weakTopics: hasActivity ? weakTopics : [],
    strongTopics: hasActivity ? strongTopics : [],
    studyPlan: hasActivity ? buildStudyPlan(weakTopics) : [],
    recentActivity: buildActivity(input.conversations, now),
    alerts: buildAlerts(
      firstName,
      hasActivity ? weakTopics : [],
      weeklyDelta,
      questionsThisWeek,
    ),
    weeklyReport,
    checkInQuestions: hasActivity ? buildCheckIns(weakTopics) : [],
    examPerformance: input.examPerformance ?? {
      attempts: 0,
      averagePercent: null,
      lastScore: null,
      topicAccuracy: [],
    },
    generatedAt: now.toISOString(),
  };
}
