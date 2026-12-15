#!/usr/bin/env node
'use strict';

const { existsSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const { join } = require('node:path');

const root = join(__dirname, '..');
const compiled = join(root, 'dist/scripts/seed-question-bank.js');
const tsSource = join(root, 'src/scripts/seed-question-bank.ts');
const tsNode = join(root, 'node_modules/ts-node/dist/bin.js');

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    env: process.env,
    stdio: 'inherit',
  });
  process.exit(result.status ?? 1);
}

if (existsSync(compiled)) {
  run(process.execPath, [compiled]);
}

if (existsSync(tsNode) && existsSync(tsSource)) {
  run(process.execPath, [
    tsNode,
    '--compiler-options',
    '{"module":"commonjs"}',
    tsSource,
  ]);
}

console.error(
  'Question seed needs a production build (dist/scripts/seed-question-bank.js) or ts-node.',
);
process.exit(1);
