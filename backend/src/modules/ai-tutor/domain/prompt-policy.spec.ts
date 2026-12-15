import { buildSocraticSystemPrompt, toLlmHistory } from './prompt-policy';

describe('prompt policy', () => {
  it('builds a Socratic Persian system prompt with subject and grade', () => {
    const prompt = buildSocraticSystemPrompt({
      subject: 'math',
      grade: 9,
      track: null,
    });
    expect(prompt).toContain('سقراطی');
    expect(prompt).toContain('ریاضی');
    expect(prompt).toContain('پایه تحصیلی دانش‌آموز: 9');
    expect(prompt).toContain('جواب نهایی');
  });

  it('drops system messages and keeps the latest history window', () => {
    const history = toLlmHistory([
      { role: 'system', content: 'hidden' },
      { role: 'assistant', content: 'welcome' },
      { role: 'user', content: 'سوال' },
    ]);
    expect(history).toEqual([
      { role: 'assistant', content: 'welcome' },
      { role: 'user', content: 'سوال' },
    ]);
  });

  it('injects OCR text into the user turn', () => {
    const history = toLlmHistory([
      {
        role: 'user',
        content: 'این عکس',
        ocrText: '۲x برابر ۱۰',
      },
    ]);
    expect(history[0].content).toContain('متن تشخیص‌داده‌شده از عکس تکلیف');
    expect(history[0].content).toContain('۲x برابر ۱۰');
  });
});
