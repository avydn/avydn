import type {
  QuestionBankRecord,
  QuestionDifficulty,
  QuestionType,
} from '../../domain/question';
import type { QuestionBankAccess } from '../../domain/question-access';

export const QUESTION_BANK_REPOSITORY = Symbol('QUESTION_BANK_REPOSITORY');

export type ListQuestionBankQuery = {
  grade?: number;
  subject?: string;
  topic?: string;
  difficulty?: QuestionDifficulty;
  type?: QuestionType;
  q?: string;
  page: number;
  pageSize: number;
  access: QuestionBankAccess;
};

export type ListQuestionBankResult = {
  items: QuestionBankRecord[];
  total: number;
  page: number;
  pageSize: number;
};

export type RandomPickQuery = {
  grade: number;
  subject: string;
  topic?: string | null;
  difficulty?: QuestionDifficulty | null;
  types?: QuestionType[];
  count: number;
  access: QuestionBankAccess;
};

export interface QuestionBankRepository {
  list(query: ListQuestionBankQuery): Promise<ListQuestionBankResult>;
  listTopics(
    access: QuestionBankAccess,
    grade?: number,
    subject?: string,
  ): Promise<string[]>;
  findById(id: string): Promise<QuestionBankRecord | null>;
  findByIds(
    ids: string[],
    access: QuestionBankAccess,
  ): Promise<QuestionBankRecord[]>;
  pickRandom(query: RandomPickQuery): Promise<QuestionBankRecord[]>;
  create(item: QuestionBankRecord): Promise<QuestionBankRecord>;
  update(item: QuestionBankRecord): Promise<QuestionBankRecord>;
  delete(id: string): Promise<void>;
  countExamLinks(id: string): Promise<number>;
}
