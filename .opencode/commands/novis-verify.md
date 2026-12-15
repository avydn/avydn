---
description: Run full CI-parity verification (lint, tests, builds, compose) without code changes.
agent: novis-ops
subtask: true
---

Run the full Novis CI-parity sweep and report PASS/FAIL per step with exact commands and failure tails. Do not edit code. Run test:e2e only if $ARGUMENTS explicitly contains "e2e". Scope note: $ARGUMENTS
