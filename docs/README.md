# docs index

- **Operational source of truth**: root `AGENTS.md` (setup, commands, env gotchas, auth/billing conventions, verify procedures).
- **Codebase map**: `docs/architecture/codebase-map.md` — module → files → entry points → tests, verified against the tree.
- **Current architecture narrative**: `docs/technical-architecture.md` — as-built Persian reference for scope 1 (student + parent).
- **Exam builder**: `docs/exam-builder-implementation.md` — implementation notes for the exam feature.
- **Student panel roadmap**: `docs/roadmap/student-panel/README.md` — phased, implementation-ready plan (desktop widgets, agent/RAG tutor, exam attempts/analytics, messenger demo, planner, study hours, rank/report card, history). Start here before building any student-panel feature.
- **Historical (pre-rename intent, not current truth)**: `docs/edusmart-backend-architecture.md`, `docs/edusmart-mvp.md`, `docs/edusmart-prd.md`, `docs/edusmart-roadmap.md`. These describe the earlier "EduSmart" proposal framing; filenames predate the Novis rename. Read them for product intent, never for current implementation facts.
- **Staging/ops runbooks**: `ops/staging/README.md`, `ops/postgres/README.md`, `ops/ci/README.md`.
- **Agent system**: `.opencode/README.md` (topology, flow, maintenance).
- **Full audit 2026-12-15**: `docs/audit/2026-12-15-full-audit.md` — evidence-based discovery, environment setup, agent reconstruction, findings (incl. P1 MinIO upstream removal), test results, remaining work.
