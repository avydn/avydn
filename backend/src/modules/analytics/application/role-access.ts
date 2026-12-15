import type { AuthUser } from '../../../common/auth';
import { AnalyticsDomainError } from '../domain/analytics.errors';

export function assertStudent(user: AuthUser): void {
  if (user.role !== 'student') {
    throw new AnalyticsDomainError(
      'FORBIDDEN',
      'داشبورد پیشرفت فقط برای دانش‌آموز در دسترس است.',
    );
  }
}

export function assertParent(user: AuthUser): void {
  if (user.role !== 'parent') {
    throw new AnalyticsDomainError(
      'FORBIDDEN',
      'داشبورد اولیاء فقط برای ولی در دسترس است.',
    );
  }
}
