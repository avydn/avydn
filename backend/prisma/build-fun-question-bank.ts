/**
 * Rebuild prisma/data/fun-question-bank.json from the fun question catalog.
 * Run: npx ts-node --compiler-options '{"module":"commonjs"}' prisma/build-fun-question-bank.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  assertFunQuestionBankCoverage,
  buildFunQuestionBankFile,
} from '../src/modules/exam/domain/fun-question-catalog';

const target = join(__dirname, 'data', 'fun-question-bank.json');
const file = buildFunQuestionBankFile();
assertFunQuestionBankCoverage(file);
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${JSON.stringify(file, null, 2)}\n`, 'utf8');
console.log(`Wrote ${file.questions.length} templates to ${target}`);
