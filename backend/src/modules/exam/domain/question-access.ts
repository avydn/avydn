import type { AuthUser, AuthUserRole } from '../../../common/auth';
import { ExamDomainError } from './exam.errors';
import { type QuestionBankRecord, type QuestionVisibility } from './question';

export const QUESTION_SCOPES = ['all', 'mine', 'shared', 'catalog'] as const;
export type QuestionScope = (typeof QUESTION_SCOPES)[number];

export type QuestionBankAccess = {
  viewerUserId: string;
  mode: 'learner' | 'educator' | 'admin';
  includeInactive: boolean;
  scope: QuestionScope;
};

export function canManageQuestionBank(role: AuthUserRole): boolean {
  return (
    role === 'teacher' || role === 'school_admin' || role === 'platform_admin'
  );
}

export function canWriteCatalog(role: AuthUserRole): boolean {
  return role === 'school_admin' || role === 'platform_admin';
}

export function isQuestionScope(value: string): value is QuestionScope {
  return (QUESTION_SCOPES as readonly string[]).includes(value);
}

export function accessForUser(
  user: AuthUser,
  options: { includeInactive?: boolean; scope?: string } = {},
): QuestionBankAccess {
  const mode: QuestionBankAccess['mode'] =
    user.role === 'platform_admin'
      ? 'admin'
      : canManageQuestionBank(user.role)
        ? 'educator'
        : 'learner';

  let scope: QuestionScope = 'all';
  if (options.scope) {
    if (!isQuestionScope(options.scope)) {
      throw new ExamDomainError('VALIDATION', 'فیلتر دسترسی سوال معتبر نیست.');
    }
    scope = options.scope;
  }

  return {
    viewerUserId: user.id,
    mode,
    includeInactive: mode !== 'learner' && Boolean(options.includeInactive),
    scope,
  };
}

export function browseAccessFor(user: AuthUser): QuestionBankAccess {
  return accessForUser(user);
}

export function questionMatchesAccess(
  item: QuestionBankRecord,
  access: QuestionBankAccess,
): boolean {
  if (!access.includeInactive && !item.isActive) return false;
  if (!isVisibleToMode(item, access)) return false;
  return matchesScope(item, access.scope, access.viewerUserId);
}

export function canViewQuestion(
  user: AuthUser,
  item: QuestionBankRecord,
): boolean {
  if (user.role === 'platform_admin') return true;
  if (item.ownerUserId === user.id) return true;
  if (item.visibility === 'catalog') {
    return item.isActive || canManageQuestionBank(user.role);
  }
  if (item.visibility === 'shared') {
    return canManageQuestionBank(user.role);
  }
  return false;
}

export function canEditQuestion(
  user: AuthUser,
  item: QuestionBankRecord,
): boolean {
  if (user.role === 'platform_admin') return true;
  if (item.ownerUserId === user.id) return true;
  if (item.visibility === 'catalog' && canWriteCatalog(user.role)) return true;
  return false;
}

/**
 * Single decision for answer-key exposure (#13): staff roles
 * (teacher/school_admin/platform_admin — same set as `canSeeAnswerKey` in
 * `application/resolve-exam-owner.ts`, via `canManageQuestionBank`) or a
 * caller who may edit this question. Learners (student/parent) never see
 * `correctKey`/`essayRubric` outside the post-submit result serializer.
 */
export function canSeeQuestionAnswerKey(
  user: AuthUser,
  item: QuestionBankRecord,
): boolean {
  return canManageQuestionBank(user.role) || canEditQuestion(user, item);
}

export function assertCanManageQuestionBank(user: AuthUser): void {
  if (!canManageQuestionBank(user.role)) {
    throw new ExamDomainError(
      'FORBIDDEN',
      'فقط معلم و مدیر می‌توانند بانک سوال را مدیریت کنند.',
    );
  }
}

export function resolveQuestionOwnership(
  user: AuthUser,
  visibility: QuestionVisibility,
): { ownerUserId: string | null; visibility: QuestionVisibility } {
  if (visibility === 'catalog') {
    if (!canWriteCatalog(user.role)) {
      throw new ExamDomainError(
        'FORBIDDEN',
        'فقط مدیر می‌تواند سوال را به بانک رسمی اضافه کند.',
      );
    }
    return { ownerUserId: user.id, visibility: 'catalog' };
  }
  return { ownerUserId: user.id, visibility };
}

export function resolveUpdateOwnership(
  user: AuthUser,
  current: QuestionBankRecord,
  visibility: QuestionVisibility,
): { ownerUserId: string | null; visibility: QuestionVisibility } {
  if (
    current.visibility === 'catalog' &&
    visibility !== 'catalog' &&
    user.role !== 'platform_admin'
  ) {
    throw new ExamDomainError(
      'FORBIDDEN',
      'سوال بانک رسمی را نمی‌توان از بانک رسمی خارج کرد. برای پنهان‌کردن، آن را غیرفعال کنید.',
    );
  }
  if (visibility === 'catalog') {
    if (!canWriteCatalog(user.role)) {
      throw new ExamDomainError(
        'FORBIDDEN',
        'فقط مدیر می‌تواند سوال را به بانک رسمی اضافه کند.',
      );
    }
    return {
      ownerUserId: current.ownerUserId,
      visibility: 'catalog',
    };
  }
  return {
    ownerUserId: current.ownerUserId ?? user.id,
    visibility,
  };
}

function isVisibleToMode(
  item: QuestionBankRecord,
  access: QuestionBankAccess,
): boolean {
  if (access.mode === 'admin') return true;
  if (item.ownerUserId === access.viewerUserId) return true;
  if (access.mode === 'learner') return item.visibility === 'catalog';
  return item.visibility === 'catalog' || item.visibility === 'shared';
}

function matchesScope(
  item: QuestionBankRecord,
  scope: QuestionScope,
  viewerUserId: string,
): boolean {
  if (scope === 'all') return true;
  if (scope === 'mine') return item.ownerUserId === viewerUserId;
  if (scope === 'shared') return item.visibility === 'shared';
  return item.visibility === 'catalog';
}
