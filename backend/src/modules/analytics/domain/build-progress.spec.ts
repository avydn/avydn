import { addDayKey, lastNWeeks, streakDays, tehranDayKey } from './calendar';
import { BASELINE_SCORE, PEER_FALLBACK_AVERAGE } from './progress-score';
import { buildProgressDashboard } from './build-progress';
import type { ProgressConversationRecord } from '../../ai-tutor/infrastructure/persistence/conversation.repository';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';
const NOW = new Date('2026-08-15T10:00:00.000Z');

function conversation(
  overrides: Partial<ProgressConversationRecord>,
): ProgressConversationRecord {
  return {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    studentId: STUDENT_ID,
    subject: 'math',
    title: 'معادله درجه دو',
    lastMessageAt: NOW,
    userMessageCount: 2,
    assistantMessageCount: 3,
    ...overrides,
  };
}

describe('buildProgressDashboard', () => {
  it('uses baseline scores and empty lists when the student is idle', () => {
    const dashboard = buildProgressDashboard({
      studentId: STUDENT_ID,
      fullName: 'آوا محمدی',
      grade: 9,
      inviteCode: 'NOVIS-9A2K',
      subjects: ['math', 'science'],
      conversations: [],
      studentEvents: [],
      peerEventsByStudent: new Map(),
      cohortSize: 0,
      now: NOW,
    });

    expect(dashboard.overallScore).toBe(BASELINE_SCORE);
    expect(dashboard.peerOverallAverage).toBe(PEER_FALLBACK_AVERAGE);
    expect(dashboard.questionsThisWeek).toBe(0);
    expect(dashboard.streakDays).toBe(0);
    expect(dashboard.weakTopics).toEqual([]);
    expect(dashboard.recentActivity).toEqual([]);
    expect(dashboard.checkInQuestions).toEqual([]);
    expect(dashboard.alerts[0]?.id).toBe('alert_quiet_week');
    expect(dashboard.subjectScores).toHaveLength(2);
    expect(dashboard.weeklyTrend).toHaveLength(6);
    expect(dashboard.weeklyTrend[5]?.weekLabel).toBe('این هفته');
  });

  it('derives scores, topics, and activity from tutor questions', () => {
    const dashboard = buildProgressDashboard({
      studentId: STUDENT_ID,
      fullName: 'آوا محمدی',
      grade: 9,
      inviteCode: 'NOVIS-9A2K',
      subjects: ['math'],
      conversations: [conversation({})],
      studentEvents: [
        {
          studentId: STUDENT_ID,
          conversationId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          subject: 'math',
          createdAt: NOW,
        },
        {
          studentId: STUDENT_ID,
          conversationId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          subject: 'math',
          createdAt: NOW,
        },
      ],
      peerEventsByStudent: new Map(),
      cohortSize: 0,
      now: NOW,
    });

    expect(dashboard.questionsThisWeek).toBe(2);
    expect(dashboard.streakDays).toBeGreaterThanOrEqual(1);
    expect(dashboard.overallScore).toBeGreaterThan(BASELINE_SCORE);
    expect(dashboard.weakTopics[0]?.topic).toBe('معادله درجه دو');
    expect(dashboard.recentActivity[0]?.href).toBe(
      '/chat/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    );
    expect(dashboard.recentActivity[0]?.type).toBe('chat');
    expect(dashboard.studyPlan).toHaveLength(1);
    expect(dashboard.weeklyReport.fileName).toContain('.pdf');
  });

  it('uses cohort peer averages when at least two classmates exist', () => {
    const peerA = [
      {
        studentId: '33333333-3333-3333-3333-333333333333',
        conversationId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        subject: 'math',
        createdAt: NOW,
      },
    ];
    const peerB = [
      {
        studentId: '44444444-4444-4444-4444-444444444444',
        conversationId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
        subject: 'math',
        createdAt: NOW,
      },
      {
        studentId: '44444444-4444-4444-4444-444444444444',
        conversationId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
        subject: 'math',
        createdAt: NOW,
      },
    ];

    const dashboard = buildProgressDashboard({
      studentId: STUDENT_ID,
      fullName: 'آوا',
      grade: 9,
      inviteCode: 'NOVIS-9A2K',
      subjects: ['math'],
      conversations: [],
      studentEvents: [],
      peerEventsByStudent: new Map([
        ['33333333-3333-3333-3333-333333333333', peerA],
        ['44444444-4444-4444-4444-444444444444', peerB],
      ]),
      cohortSize: 2,
      now: NOW,
    });

    expect(dashboard.peerOverallAverage).not.toBe(PEER_FALLBACK_AVERAGE);
  });
});

describe('calendar helpers used by progress', () => {
  it('counts a streak that includes today', () => {
    const today = tehranDayKey(NOW);
    expect(streakDays([today, addDayKey(today, -1)], today)).toBe(2);
    expect(streakDays([addDayKey(today, -3)], today)).toBe(0);
  });

  it('builds six Tehran weeks ending this week', () => {
    const weeks = lastNWeeks(NOW, 6);
    expect(weeks).toHaveLength(6);
    expect(weeks[5]?.label).toBe('این هفته');
  });
});
