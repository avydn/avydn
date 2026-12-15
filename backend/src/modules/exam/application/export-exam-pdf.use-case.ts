import { existsSync } from 'fs';
import { join } from 'path';
import { Inject, Injectable } from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import PDFDocument = require('pdfkit');
import type { AuthUser } from '../../../common/auth';
import { subjectLabel } from '../../ai-tutor/domain/subjects';
import { DIFFICULTY_LABELS_FA, TYPE_LABELS_FA } from '../domain/question';
import { ExamDomainError } from '../domain/exam.errors';
import {
  EXAM_REPOSITORY,
  type ExamRepository,
} from '../infrastructure/persistence/exam.repository';
import {
  assertCanAccessExam,
  shouldShowAnswerKeyInPdf,
} from './resolve-exam-owner';
import { ProfileFacade } from '../../profile/application/profile.facade';

@Injectable()
export class ExportExamPdfUseCase {
  constructor(
    @Inject(EXAM_REPOSITORY) private readonly exams: ExamRepository,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(authUser: AuthUser, examId: string): Promise<Buffer> {
    const exam = await this.exams.findById(examId);
    if (!exam?.questions) {
      throw new ExamDomainError('NOT_FOUND', 'آزمون پیدا نشد.');
    }
    assertCanAccessExam(this.profiles, authUser, exam);

    // #54: the persisted flag alone must never disclose the key — learner
    // creators could set it on their own catalog exams. It is honored only
    // for staff-created exams; staff requesters always see the key. The
    // creator lookup is skipped when it cannot change the outcome (flag
    // off, or creator === requester, whose role is already in play).
    let creatorRole: AuthUser['role'] | null = null;
    if (exam.includeAnswerKey && exam.creatorUserId !== authUser.id) {
      creatorRole =
        typeof this.profiles.userRole === 'function'
          ? await this.profiles.userRole(exam.creatorUserId)
          : null;
    } else if (exam.creatorUserId === authUser.id) {
      creatorRole = authUser.role;
    }
    const showKey = shouldShowAnswerKeyInPdf({
      requesterRole: authUser.role,
      creatorRole,
      includeAnswerKey: exam.includeAnswerKey,
    });

    return renderExamPdf(
      {
        title: exam.title,
        grade: exam.grade,
        subject: exam.subject,
        topic: exam.topic,
        difficulty: exam.difficulty,
        questions: exam.questions,
      },
      showKey,
    );
  }
}

function resolveFontPath(): string {
  const candidates = [
    join(__dirname, '../../analytics/assets/NotoNaskhArabic-Regular.ttf'),
    join(
      process.cwd(),
      'src/modules/analytics/assets/NotoNaskhArabic-Regular.ttf',
    ),
    join(process.cwd(), 'modules/analytics/assets/NotoNaskhArabic-Regular.ttf'),
    '/usr/share/fonts/truetype/noto/NotoNaskhArabic-Regular.ttf',
  ];
  const found = candidates.find((path) => existsSync(path));
  if (!found) {
    throw new ExamDomainError(
      'VALIDATION',
      'فونت فارسی برای PDF در دسترس نیست.',
    );
  }
  return found;
}

async function renderExamPdf(
  exam: {
    title: string;
    grade: number;
    subject: string;
    topic: string | null;
    difficulty: string | null;
    questions: Array<{
      sortOrder: number;
      points: number;
      question: {
        type: 'multiple_choice' | 'essay';
        difficulty: 'easy' | 'medium' | 'hard' | 'konkoor';
        stem: string;
        choices: Array<{ key: string; text: string }> | null;
        correctKey: string | null;
        essayRubric: string | null;
      };
    }>;
  },
  showKey: boolean,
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

    line('Novis — آزمون‌ساز', 16);
    doc.moveDown(0.4);
    line(exam.title, 14);
    line(
      `پایه ${exam.grade} · ${subjectLabel(exam.subject)}${
        exam.topic ? ` · ${exam.topic}` : ''
      }`,
    );
    if (exam.difficulty) {
      line(
        `سطح: ${DIFFICULTY_LABELS_FA[exam.difficulty as keyof typeof DIFFICULTY_LABELS_FA] ?? exam.difficulty}`,
      );
    }
    doc.moveDown(0.6);

    for (const link of exam.questions) {
      const q = link.question;
      line(
        `${link.sortOrder}. [${TYPE_LABELS_FA[q.type]}] (${link.points} نمره)`,
        12,
      );
      line(q.stem, 11);
      if (q.type === 'multiple_choice' && q.choices) {
        for (const choice of q.choices) {
          line(`   ${choice.key}) ${choice.text}`, 11);
        }
      }
      if (showKey) {
        if (q.type === 'multiple_choice' && q.correctKey) {
          line(`پاسخ: ${q.correctKey}`, 10);
        }
        if (q.type === 'essay' && q.essayRubric) {
          line(`راهنمای نمره: ${q.essayRubric}`, 10);
        }
      }
      doc.moveDown(0.45);
    }

    doc.end();
  });
}
