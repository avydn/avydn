import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ProfileFacade } from '../../profile/application/profile.facade';
import { AnalyticsDomainError } from '../domain/analytics.errors';
import { renderWeeklyReportPdf } from '../infrastructure/weekly-report.pdf';
import {
  AssembleProgressUseCase,
  rethrowProfileError,
} from './assemble-progress.use-case';

export type WeeklyReportPdf = {
  fileName: string;
  buffer: Buffer;
};

@Injectable()
export class GetWeeklyReportPdfUseCase {
  constructor(
    private readonly assemble: AssembleProgressUseCase,
    private readonly profiles: ProfileFacade,
  ) {}

  async execute(
    authUser: AuthUser,
    studentId: string,
  ): Promise<WeeklyReportPdf> {
    if (authUser.role === 'student') {
      if (authUser.id !== studentId) {
        throw new AnalyticsDomainError(
          'FORBIDDEN',
          'فقط گزارش پیشرفت خودتان را می‌توانید دانلود کنید.',
        );
      }
    } else if (authUser.role === 'parent') {
      await this.profiles
        .requireLinkedChild(authUser, studentId)
        .catch(rethrowProfileError);
    } else {
      throw new AnalyticsDomainError(
        'FORBIDDEN',
        'گزارش هفتگی برای این نقش در دسترس نیست.',
      );
    }

    const dashboard = await this.assemble.execute(studentId);
    const buffer = await renderWeeklyReportPdf(dashboard);
    return { fileName: dashboard.weeklyReport.fileName, buffer };
  }
}
