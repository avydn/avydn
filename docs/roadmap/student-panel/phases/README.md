# Phase index

One file per phase. Each is a standalone implementation checklist suitable for a GitHub issue.

| Phase | File | Status |
|---|---|---|
| 0 | `phase-0-foundations.md` | done |
| 1 | `phase-1-study-desktop.md` | done |
| 2 | `phase-2-exams-analytics.md` | done |
| 3 | `phase-3-rag-agent.md` | done |
| 4 | `phase-4-planner.md` | done |
| 5 | `phase-5-messaging.md` | done |
| 6 | `phase-6-rank-report-card.md` | done |
| 7 | `phase-7-chat-history.md` | done |

## Issue template

```md
Title: [student-panel][phase-N] <goal>

## Goal
<copy from phase file>

## Depends on
<phase list>

## Tasks
<copy the ordered checklist>

## Acceptance criteria
<copy from phase file>

## Out of scope
<copy from phase file>

## Verification
<copy the commands block>
```

## Rules for starting a phase

1. Dependencies are merged and their flags are deployed.
2. The issue exists and the checklist is pasted.
3. Environment is known (`sh ops/staging/env-detect.sh`); local means prepare-only.
4. Branch from up-to-date `main`; do not mix two phases in one PR.

Update the `Status` column here (and the phase file header) when a phase moves to in-progress/done.
