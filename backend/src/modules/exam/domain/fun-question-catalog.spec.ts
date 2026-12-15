import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SUBJECT_IDS } from '../../ai-tutor/domain/subjects';
import { validateQuestionDraft } from './question';
import {
  FUN_QUESTION_GRADES,
  FUN_QUESTION_SOURCE,
  FUN_QUESTIONS_PER_SLOT,
  assertFunQuestionBankCoverage,
  buildFunQuestionBankFile,
  expandFunQuestionBank,
  type FunQuestionBankFile,
} from './fun-question-catalog';

const JSON_PATH = join(
  __dirname,
  '../../../../prisma/data/fun-question-bank.json',
);

function loadJsonFile(): FunQuestionBankFile {
  return JSON.parse(readFileSync(JSON_PATH, 'utf8')) as FunQuestionBankFile;
}

describe('fun question bank catalog', () => {
  const file = buildFunQuestionBankFile();

  it('covers every subject with enough multiple-choice templates', () => {
    expect(() => assertFunQuestionBankCoverage(file)).not.toThrow();
    expect(file.source).toBe(FUN_QUESTION_SOURCE);
    expect(file.questions).toHaveLength(
      SUBJECT_IDS.length * FUN_QUESTIONS_PER_SLOT,
    );
  });

  it('expands a non-empty list for every grade and subject', () => {
    const expanded = expandFunQuestionBank(file);
    expect(expanded).toHaveLength(
      FUN_QUESTION_GRADES.length * SUBJECT_IDS.length * FUN_QUESTIONS_PER_SLOT,
    );

    for (const grade of FUN_QUESTION_GRADES) {
      for (const subject of SUBJECT_IDS) {
        const slot = expanded.filter(
          (item) => item.grade === grade && item.subject === subject,
        );
        expect(slot.length).toBeGreaterThanOrEqual(FUN_QUESTIONS_PER_SLOT);
        const stems = slot.map((item) => item.stem);
        expect(new Set(stems).size).toBe(stems.length);
        for (const item of slot) {
          expect(item.type).toBe('multiple_choice');
          expect(item.stem.includes('{')).toBe(false);
          expect(item.choices).toHaveLength(4);
          expect(
            item.choices.some((choice) => choice.key === item.correctKey),
          ).toBe(true);
          expect(() =>
            validateQuestionDraft({
              type: item.type,
              difficulty: item.difficulty,
              grade: item.grade,
              subject: item.subject,
              topic: item.topic,
              stem: item.stem,
              choices: item.choices,
              correctKey: item.correctKey,
              source: item.source,
              visibility: 'catalog',
            }),
          ).not.toThrow();
        }
      }
    }
  });

  it('matches the committed JSON file used by seed', () => {
    expect(loadJsonFile()).toEqual(file);
  });
});
