---
description: Pick up the next open launch-gate issue in number order, implement it through the orchestrated workflow, and deploy to staging when green.
agent: novis-orchestrator
---

Run the autonomous next-issue loop for: $ARGUMENTS (empty = next in order; an item/issue number is accepted only if it IS the next open one).

1. Load skills `novis-env` (always) and `novis-staging` (only on server). Record `NOVIS_WHERE` / `NOVIS_ENV` first — on local, deploys become printed handoffs, never executions.
2. Find the candidate: `gh issue list -l launch-gate -s open` (open, lowest number first, excluding the epic #4). That single issue is the only candidate. Enforce number order + the AGENTS.md out-of-scope list — refuse anything else unless the issue marks it parallel-safe.
3. Run the `/novis-task` workflow for that issue: explorer scout → contract-first backend/frontend dispatch → `@novis-reviewer` → `@novis-ops`.
4. Red gate: reviewer `REQUEST_CHANGES` or any ops step FAIL → stop, report findings, no deploy.
5. Green gate (`APPROVE` + all ops PASS): on server/staging delegate the deploy to `@novis-deploy` (backup → up → migrate → seed → public-URL health). On local, print the exact server handoff commands instead.
6. Post evidence to the issue (`gh issue comment <n> -b "..."`: files changed, test output, staging proof URLs); only the human closes the issue, and production deploys always need explicit human `CONFIRM_PROD=yes`.
