import { Injectable, Optional } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import type { ProgressDashboard } from '../domain/build-progress';
import type {
  DashboardPrefs,
  DashboardPrefsInput,
} from '../domain/dashboard-prefs';
import type { DesktopResponse } from '../domain/desktop';
import { ExamFacade } from '../../exam/application/exam.facade';
import { EstimateRankUseCase } from './estimate-rank.use-case';
import {
  GetReportCardUseCase,
  type ReportCard,
} from './get-report-card.use-case';
import { renderReportCardPdf } from '../infrastructure/report-card.pdf';
import { GetDashboardPrefsUseCase } from './get-dashboard-prefs.use-case';
import { GetDesktopUseCase } from './get-desktop.use-case';
import { GetParentDashboardUseCase } from './get-parent-dashboard.use-case';
import { GetStudentDashboardUseCase } from './get-student-dashboard.use-case';
import {
  GetWeeklyReportPdfUseCase,
  type WeeklyReportPdf,
} from './get-weekly-report-pdf.use-case';
import { UpdateDashboardPrefsUseCase } from './update-dashboard-prefs.use-case';

@Injectable()
export class AnalyticsFacade {
  constructor(
    private readonly studentDashboard: GetStudentDashboardUseCase,
    private readonly parentDashboard: GetParentDashboardUseCase,
    private readonly weeklyPdf: GetWeeklyReportPdfUseCase,
    private readonly getPrefs: GetDashboardPrefsUseCase,
    private readonly updatePrefs: UpdateDashboardPrefsUseCase,
    private readonly getDesktopUseCase: GetDesktopUseCase,
    private readonly exams: ExamFacade,
    @Optional() private readonly estimateRankUseCase?: EstimateRankUseCase,
    @Optional() private readonly reportCard?: GetReportCardUseCase,
  ) {}

  getStudentDashboard(authUser: AuthUser): Promise<ProgressDashboard> {
    return this.studentDashboard.execute(authUser);
  }

  getParentDashboard(
    authUser: AuthUser,
    studentId: string,
  ): Promise<ProgressDashboard> {
    return this.parentDashboard.execute(authUser, studentId);
  }

  getWeeklyReportPdf(
    authUser: AuthUser,
    studentId: string,
  ): Promise<WeeklyReportPdf> {
    return this.weeklyPdf.execute(authUser, studentId);
  }

  getDashboardPrefs(authUser: AuthUser): Promise<DashboardPrefs> {
    return this.getPrefs.execute(authUser);
  }

  updateDashboardPrefs(
    authUser: AuthUser,
    input: DashboardPrefsInput,
  ): Promise<DashboardPrefs> {
    return this.updatePrefs.execute(authUser, input);
  }

  getDesktop(authUser: AuthUser): Promise<DesktopResponse> {
    return this.getDesktopUseCase.execute(authUser);
  }

  estimateRank(authUser: AuthUser) {
    if (!this.estimateRankUseCase)
      throw new Error('Rank estimation unavailable');
    return this.estimateRankUseCase.execute(authUser);
  }

  rankForStudent(studentId: string) {
    if (!this.estimateRankUseCase)
      throw new Error('Rank estimation unavailable');
    return this.estimateRankUseCase.forStudent(studentId);
  }

  getReportCard(
    authUser: AuthUser,
    studentId: string,
    period?: { from?: string; to?: string },
  ): Promise<ReportCard> {
    if (!this.reportCard) throw new Error('Report card unavailable');
    return this.reportCard.execute(authUser, studentId, period);
  }

  async getReportCardPdf(
    authUser: AuthUser,
    studentId: string,
    period?: { from?: string; to?: string },
  ): Promise<{ fileName: string; buffer: Buffer }> {
    if (!this.reportCard) throw new Error('Report card unavailable');
    const card = await this.reportCard.execute(authUser, studentId, period);
    const buffer = await renderReportCardPdf(card);
    return {
      fileName: `novis-report-card-${studentId.slice(0, 8)}.pdf`,
      buffer,
    };
  }

  /** Trusted student id; used by the tutor tools. Never imports chat data. */
  async getWeakTopics(studentId: string) {
    const signals = await this.exams.getStudentExamSignals(studentId);
    return signals.topicAccuracy
      .slice()
      .sort((a, b) => a.correctRate - b.correctRate)
      .slice(0, 5)
      .map((topic) => ({
        id: topic.topic,
        subject: '',
        topic: topic.topic,
        mastery: Math.round(topic.correctRate * 100),
        trend: 'flat' as const,
      }));
  }
}
