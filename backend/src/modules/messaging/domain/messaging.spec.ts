import { assertMessageContent, previewFromContent } from './message';
import { assertParticipant, unreadCount, type ThreadRecord } from './thread';

const thread: ThreadRecord = {
  id: 't1',
  subject: 'پشتیبانی',
  createdByUserId: 'student',
  lastMessageAt: new Date('2026-12-10T10:00:00Z'),
  createdAt: new Date('2026-12-10T09:00:00Z'),
  participants: [
    {
      userId: 'student',
      role: 'student',
      lastReadAt: new Date('2026-12-10T09:30:00Z'),
    },
    {
      userId: 'support',
      role: 'support',
      lastReadAt: null,
    },
  ],
  messages: [
    {
      id: 'm1',
      threadId: 't1',
      senderId: 'support',
      content: 'خوش آمدید',
      createdAt: new Date('2026-12-10T09:10:00Z'),
    },
    {
      id: 'm2',
      threadId: 't1',
      senderId: 'student',
      content: 'سوال من',
      createdAt: new Date('2026-12-10T09:40:00Z'),
    },
    {
      id: 'm3',
      threadId: 't1',
      senderId: 'support',
      content: 'پاسخ',
      createdAt: new Date('2026-12-10T09:50:00Z'),
    },
  ],
};

describe('messaging domain', () => {
  it('computes unread only from newer messages by other participants', () => {
    expect(unreadCount(thread, 'student')).toBe(1);
    expect(
      unreadCount(
        {
          ...thread,
          participants: thread.participants.map((item) =>
            item.userId === 'student'
              ? { ...item, lastReadAt: new Date('2026-12-10T09:55:00Z') }
              : item,
          ),
        },
        'student',
      ),
    ).toBe(0);
    expect(unreadCount(thread, 'support')).toBe(1);
  });

  it('hides threads from non-participants', () => {
    expect(() => assertParticipant(thread, 'student')).not.toThrow();
    expect(() => assertParticipant(thread, 'intruder')).toThrow('NOT_FOUND');
  });

  it('trims and validates message content', () => {
    expect(assertMessageContent('  سلام   دنیا  ')).toBe('سلام دنیا');
    expect(() => assertMessageContent('   ')).toThrow();
    expect(() => assertMessageContent('<b>سلام</b>')).toThrow();
    expect(() => assertMessageContent('x'.repeat(2001))).toThrow();
  });

  it('truncates previews safely', () => {
    expect(previewFromContent('کوتاه')).toBe('کوتاه');
    expect(previewFromContent('x'.repeat(200)).length).toBe(120);
  });
});
