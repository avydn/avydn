import type { AuthUser } from '../../../common/auth';
import { AiTutorDomainError } from '../domain/ai-tutor.errors';

export function assertStudent(user: AuthUser): void {
  if (user.role !== 'student') {
    throw new AiTutorDomainError(
      'FORBIDDEN',
      'معلم هوشمند فقط برای دانش‌آموزان در دسترس است.',
    );
  }
}
