import { existsSync } from 'fs';
import { join } from 'path';
// pdfkit is CommonJS `export =`; keep a require import for the constructor.
// eslint-disable-next-line @typescript-eslint/no-require-imports
import PDFDocument = require('pdfkit');
import type { ProgressDashboard } from '../domain/build-progress';

function resolveFontPath(): string {
  const candidates = [
    join(__dirname, '../assets/NotoNaskhArabic-Regular.ttf'),
    join(
      process.cwd(),
      'src/modules/analytics/assets/NotoNaskhArabic-Regular.ttf',
    ),
    join(process.cwd(), 'modules/analytics/assets/NotoNaskhArabic-Regular.ttf'),
    '/usr/share/fonts/truetype/noto/NotoNaskhArabic-Regular.ttf',
  ];
  const found = candidates.find((path) => existsSync(path));
  if (!found) {
    throw new Error(
      'Persian PDF font is missing (NotoNaskhArabic-Regular.ttf).',
    );
  }
  return found;
}

export async function renderWeeklyReportPdf(
  dashboard: ProgressDashboard,
): Promise<Buffer> {
  const fontPath = resolveFontPath();

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.font(fontPath);
    const width = doc.page.width - 96;

    const line = (text: string, size = 12) => {
      doc.fontSize(size);
      doc.text(text, 48, doc.y, { width, align: 'right' });
    };

    line('Novis — گزارش هفتگی', 18);
    doc.moveDown(0.6);
    line(dashboard.fullName, 14);
    line(dashboard.weeklyReport.weekLabel);
    doc.moveDown(0.5);
    line(`نمره کلی: ${dashboard.overallScore}`);
    line(`میانگین هم‌پایه: ${dashboard.peerOverallAverage}`);
    line(`سوال این هفته: ${dashboard.questionsThisWeek}`);
    line(`روزهای پیاپی: ${dashboard.streakDays}`);
    doc.moveDown(0.6);
    line(dashboard.weeklyReport.summary);
    doc.moveDown(0.6);
    line('نقاط قوت', 13);
    if (dashboard.weeklyReport.highlights.length === 0) {
      line('—');
    } else {
      for (const item of dashboard.weeklyReport.highlights) {
        line(`• ${item}`);
      }
    }
    doc.moveDown(0.5);
    line('تمرکز پیشنهادی', 13);
    if (dashboard.weeklyReport.focusAreas.length === 0) {
      line('—');
    } else {
      for (const item of dashboard.weeklyReport.focusAreas) {
        line(`• ${item}`);
      }
    }

    doc.end();
  });
}
