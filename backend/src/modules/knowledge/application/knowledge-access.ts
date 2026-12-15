import type { AuthUser } from '../../../common/auth';
import { KnowledgeDomainError } from '../domain/knowledge.errors';

export function assertPlatformAdmin(authUser: AuthUser): void {
  if (authUser.role !== 'platform_admin') {
    throw new KnowledgeDomainError(
      'FORBIDDEN',
      'دانشنامه فقط برای مدیر پلتفرم در دسترس است.',
    );
  }
}
