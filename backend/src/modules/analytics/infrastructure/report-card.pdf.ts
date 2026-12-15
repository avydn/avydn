import { existsSync } from 'fs';
import { join } from 'path';
// pdfkit is CommonJS `export =`; keep a require import for the constructor.
// eslint-disable-next-line @typescript-eslint/no-require-imports
import PDFDocument = require('pdfkit');
import type { ReportCard } from '../application/get-report-card.use-case';

function resolveFontPath(): string {
  const candidates = [
    join(__dirname, '../assets/NotoNaskhArabic-Regular.ttf'),
    join(
      process.cwd(),
      'src/modules/analytics/assets/NotoNaskhArabic-Regular.ttf',
    ),
    join(process.cwd(), 'modules/analytics/assets/NotoNaskhArabic-Regular.ttf'),
  ];
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error('Persian PDF font is missing.');
  return found;
}

/** RTL Persian report card; safe on empty data. */
export async function renderReportCardPdf(card: ReportCard): Promise<Buffer> {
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

    line('Novis — کارنامه تحصیلی', 18);
    doc.moveDown(0.5);
    line(`دانشآموز: ${card.student.fullName}`, 13);
    line(`بازه: ${card.period.label}`);
    doc.moveDown(0.5);
    line(`آزمونها: ${card.exams.length}`);
    line(`مجموع مطالعه: ${card.study.totalMinutes} دقیقه`);
    line(`روزهای فعال: ${card.study.activeDays}`);
    doc.moveDown(0.5);

    line('آزمونها', 13);
    if (card.exams.length === 0) line('—');
    for (const exam of card.exams.slice(0, 20)) {
      line(`${exam.title} — ${exam.percent}٪ (${exam.at})`);
    }
    doc.moveDown(0.5);

    line('درسها', 13);
    if (card.subjects.length === 0) line('—');
    for (const subject of card.subjects.slice(0, 12)) {
      line(`${subject.subject}: میانگین ${subject.averagePercent}٪`);
    }
    doc.moveDown(0.5);

    line('نقاط قوت و ضعف', 13);
    line(`قوت: ${card.topics.strong.join('، ') || '—'}`);
    line(`ضعف: ${card.topics.weak.join('، ') || '—'}`);
    doc.moveDown(0.5);

    const rank = card.rank;
    if (rank?.enabled) {
      line(
        `تخمین تراز: ${rank.traz} (بازه ${rank.trazRange[0]}–${rank.trazRange[1]})`,
        13,
      );
      line(
        `رتبه تخمینی: ${rank.rank} (بازه ${rank.rankRange[0]}–${rank.rankRange[1]})`,
      );
      line(rank.disclaimer, 10);
    } else {
      line('تخمین رتبه در حال حاضر در دسترس نیست.', 11);
    }

    doc.end();
  });
}
