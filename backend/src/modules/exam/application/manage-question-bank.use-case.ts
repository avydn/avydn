import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { ExamDomainError } from '../domain/exam.errors';
import {
  assertCanManageQuestionBank,
  canEditQuestion,
  canViewQuestion,
  resolveQuestionOwnership,
  resolveUpdateOwnership,
} from '../domain/question-access';
import {
  validateQuestionDraft,
  type QuestionBankRecord,
  type QuestionDraftInput,
} from '../domain/question';
import {
  QUESTION_BANK_REPOSITORY,
  type QuestionBankRepository,
} from '../infrastructure/persistence/question-bank.repository';

@Injectable()
export class CreateQuestionUseCase {
  constructor(
    @Inject(QUESTION_BANK_REPOSITORY)
    private readonly bank: QuestionBankRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    input: QuestionDraftInput,
  ): Promise<QuestionBankRecord> {
    assertCanManageQuestionBank(authUser);
    const draft = validateQuestionDraft(input);
    const ownership = resolveQuestionOwnership(authUser, draft.visibility);
    const now = new Date();
    return this.bank.create({
      id: randomUUID(),
      ...draft,
      ownerUserId: ownership.ownerUserId,
      visibility: ownership.visibility,
      createdAt: now,
      updatedAt: now,
    });
  }
}

@Injectable()
export class GetQuestionUseCase {
  constructor(
    @Inject(QUESTION_BANK_REPOSITORY)
    private readonly bank: QuestionBankRepository,
  ) {}

  async execute(authUser: AuthUser, id: string): Promise<QuestionBankRecord> {
    const item = await this.bank.findById(id);
    if (!item || !canViewQuestion(authUser, item)) {
      throw new ExamDomainError('NOT_FOUND', 'سوال پیدا نشد.');
    }
    if (authUser.role === 'student' || authUser.role === 'parent') {
      return { ...item, correctKey: null, essayRubric: null };
    }
    return item;
  }
}

@Injectable()
export class UpdateQuestionUseCase {
  constructor(
    @Inject(QUESTION_BANK_REPOSITORY)
    private readonly bank: QuestionBankRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    id: string,
    input: Partial<QuestionDraftInput>,
  ): Promise<QuestionBankRecord> {
    assertCanManageQuestionBank(authUser);
    const current = await this.bank.findById(id);
    if (!current || !canViewQuestion(authUser, current)) {
      throw new ExamDomainError('NOT_FOUND', 'سوال پیدا نشد.');
    }
    if (!canEditQuestion(authUser, current)) {
      throw new ExamDomainError(
        'FORBIDDEN',
        'اجازهٔ ویرایش این سوال را ندارید.',
      );
    }

    const draft = validateQuestionDraft({
      type: input.type ?? current.type,
      difficulty: input.difficulty ?? current.difficulty,
      grade: input.grade ?? current.grade,
      subject: input.subject ?? current.subject,
      topic: input.topic ?? current.topic,
      stem: input.stem ?? current.stem,
      choices: input.choices !== undefined ? input.choices : current.choices,
      correctKey:
        input.correctKey !== undefined ? input.correctKey : current.correctKey,
      essayRubric:
        input.essayRubric !== undefined
          ? input.essayRubric
          : current.essayRubric,
      source: input.source !== undefined ? input.source : current.source,
      year: input.year !== undefined ? input.year : current.year,
      visibility: input.visibility ?? current.visibility,
      isActive: input.isActive ?? current.isActive,
    });

    const ownership = resolveUpdateOwnership(
      authUser,
      current,
      draft.visibility,
    );
    return this.bank.update({
      ...current,
      ...draft,
      ownerUserId: ownership.ownerUserId,
      visibility: ownership.visibility,
      updatedAt: new Date(),
    });
  }
}

@Injectable()
export class DeleteQuestionUseCase {
  constructor(
    @Inject(QUESTION_BANK_REPOSITORY)
    private readonly bank: QuestionBankRepository,
  ) {}

  async execute(authUser: AuthUser, id: string): Promise<void> {
    assertCanManageQuestionBank(authUser);
    const current = await this.bank.findById(id);
    if (!current || !canViewQuestion(authUser, current)) {
      throw new ExamDomainError('NOT_FOUND', 'سوال پیدا نشد.');
    }
    if (!canEditQuestion(authUser, current)) {
      throw new ExamDomainError('FORBIDDEN', 'اجازهٔ حذف این سوال را ندارید.');
    }
    const used = await this.bank.countExamLinks(id);
    if (used > 0) {
      throw new ExamDomainError(
        'VALIDATION',
        'این سوال در آزمون استفاده شده است. به‌جای حذف، آن را غیرفعال کنید.',
      );
    }
    await this.bank.delete(id);
  }
}
