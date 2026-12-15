import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { AnalyticsDomainError } from '../../domain/analytics.errors';
import type { DashboardPrefs } from '../../domain/dashboard-prefs';
import type { DashboardPrefsRepository } from './dashboard-prefs.repository';

@Injectable()
export class PrismaDashboardPrefsRepository implements DashboardPrefsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findRaw(studentId: string): Promise<unknown> {
    const row = await this.prisma.student.findUnique({
      where: { userId: studentId },
      select: { dashboardPrefsJson: true },
    });
    if (!row) {
      throw new AnalyticsDomainError('NOT_FOUND', 'دانش‌آموز پیدا نشد.');
    }
    return row.dashboardPrefsJson;
  }

  async save(studentId: string, prefs: DashboardPrefs): Promise<void> {
    const result = await this.prisma.student.updateMany({
      where: { userId: studentId },
      data: {
        dashboardPrefsJson: prefs,
      },
    });
    if (result.count === 0) {
      throw new AnalyticsDomainError('NOT_FOUND', 'دانش‌آموز پیدا نشد.');
    }
  }
}
