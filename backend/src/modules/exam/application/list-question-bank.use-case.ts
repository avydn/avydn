import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth';
import { assertGrade } from '../domain/question';
import {
  isQuestionDifficulty,
  isQuestionType,
  type QuestionDifficulty,
  type QuestionType,
} from '../domain/question';
import { accessForUser, browseAccessFor } from '../domain/question-access';
import { ExamDomainError } from '../domain/exam.errors';
import { canSeeAnswerKey } from './resolve-exam-owner';
import {
  QUESTION_BANK_REPOSITORY,
  type ListQuestionBankResult,
  type QuestionBankRepository,
} from '../infrastructure/persistence/question-bank.repository';

const PAGE_SIZE_MAX = 50;

@Injectable()
export class ListQuestionBankUseCase {
  constructor(
    @Inject(QUESTION_BANK_REPOSITORY)
    private readonly bank: QuestionBankRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    query: {
      grade?: number;
      subject?: string;
      topic?: string;
      difficulty?: string;
      type?: string;
      q?: string;
      page?: number;
      pageSize?: number;
      scope?: string;
      includeInactive?: boolean;
    },
  ): Promise<ListQuestionBankResult> {
    if (query.grade != null) assertGrade(query.grade);

    let difficulty: QuestionDifficulty | undefined;
    if (query.difficulty) {
      if (!isQuestionDifficulty(query.difficulty)) {
        throw new ExamDomainError('VALIDATION', 'سطح دشواری معتبر نیست.');
      }
      difficulty = query.difficulty;
    }

    let type: QuestionType | undefined;
    if (query.type) {
      if (!isQuestionType(query.type)) {
        throw new ExamDomainError('VALIDATION', 'نوع سوال معتبر نیست.');
      }
      type = query.type;
    }

    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(PAGE_SIZE_MAX, Math.max(1, query.pageSize ?? 20));

    const result = await this.bank.list({
      grade: query.grade,
      subject: query.subject,
      topic: query.topic,
      difficulty,
      type,
      q: query.q?.trim() || undefined,
      page,
      pageSize,
      access: accessForUser(authUser, {
        includeInactive: query.includeInactive,
        scope: query.scope,
      }),
    });

    if (!canSeeAnswerKey(authUser.role)) {
      return {
        ...result,
        items: result.items.map((item) => ({
          ...item,
          correctKey: null,
          essayRubric: null,
        })),
      };
    }

    return result;
  }
}

@Injectable()
export class ListTopicsUseCase {
  constructor(
    @Inject(QUESTION_BANK_REPOSITORY)
    private readonly bank: QuestionBankRepository,
  ) {}

  async execute(
    authUser: AuthUser,
    grade?: number,
    subject?: string,
  ): Promise<string[]> {
    if (grade != null) assertGrade(grade);
    return this.bank.listTopics(browseAccessFor(authUser), grade, subject);
  }
}
