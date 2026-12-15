# Phase 6 — Rank estimate, score summary, report card

- **Status:** done
- **Goal:** a transparent, non-official rank/score estimate and a downloadable report card built from real exam and study data.
- **Depends on:** phase 1 (study), phase 2 (exams); phase 4 preferred for richer signals
- **Estimate:** 6–8 days
- **Feature mapping:** capability 8 (rank/score estimate + report card)

## Preconditions

- [ ] Exam attempts and analytics live (phase 2)
- [ ] Study sessions/stats live (phase 1)
- [ ] `RankBenchmark` table exists (phase 0)
- [ ] Decision D1 (dataset) recorded; if unavailable, ship with illustrative seed and explicit labeling

## Tasks

### 1. Benchmark seed

- [ ] `backend/prisma/seed-rank-benchmarks.ts`: idempotent upsert by `(year, track, traz)`, monotonic traz→rank, `source="illustrative"` unless verified.
- [ ] npm script `prisma:seed:rank`.
- [ ] Document how to replace the seed with a verified dataset.
- [ ] Unit test interpolation boundaries (below min, above max, exact points).

### 2. Rank domain

- [ ] `backend/src/modules/analytics/domain/rank-estimate.ts`: factors (exam accuracy, topic coverage, study consistency), weights, traz mapping (4000..10000), percentile from cohort, rank from benchmark interpolation, ranges, confidence.
- [ ] Cohort: same grade + track, attempts in last 90 days; `<20` → low confidence; no data → disabled with reason.
- [ ] Pure functions with injected `now`; no Prisma.
- [ ] Specs: insufficient data, cohort < 20, monotonicity, ranges include point estimate, disabled flag, exact-bound interpolation, rounding.

### 3. Data assembly

- [ ] `EstimateRankUseCase` in analytics: pull exam signals (exam facade), study stats (workspace facade), cohort distribution (profile/exam facade), benchmark repository.
- [ ] Cache nothing in MVP; keep queries indexed.
- [ ] `GET /dashboard/student/estimate` with `RANK_ESTIMATION_ENABLED` handling.

### 4. Report card

- [ ] `GetReportCardUseCase`: period filter (default 90 days), exams, subject averages/trend, study totals, strong/weak topics, rank estimate.
- [ ] Student self or verified parent only.
- [ ] `GET /reports/report-card/:studentId` + DTO.
- [ ] `GET /reports/report-card/:studentId/pdf`: PDFKit + `assets/NotoNaskhArabic-Regular.ttf`, RTL, Persian filename, safe when data is empty.
- [ ] Ensure the font is copied to `dist` in the image (existing CI assertion pattern).
- [ ] Specs: period filtering, empty data, parent access, PDF returns a buffer and content type.

### 5. Frontend

- [ ] `lib/api/reports.ts` + `lib/reports/types.ts`.
- [ ] `/reports` page; student self and parent child selector (`fetchMyChildren`).
- [ ] `RankEstimateCard`: traz, rank range, percentile, confidence chip, factor bars, prominent non-official disclaimer.
- [ ] Disabled state: exact requirements ("حداقل ۳ آزمون و ۵ روز مطالعه") with links.
- [ ] `ReportCardTable`: exams, subject averages, trend, study totals; period picker.
- [ ] PDF download via blob helper (follow `downloadWeeklyReportPdf`).
- [ ] Desktop widgets `rankEstimate` and `lastExamScore` populate.
- [ ] Responsive, RTL, loading/error/empty.

### 6. E2E

- [ ] Seed benchmarks → submit 3 attempts + sessions → estimate returns ranges and confidence.
- [ ] With `<3` attempts → `enabled:false, reason:"insufficient_data"`.
- [ ] `RANK_ESTIMATION_ENABLED=false` → disabled reason.
- [ ] Report card PDF returns `application/pdf`, Persian filename, valid bytes.
- [ ] Unlinked parent denied.

## Acceptance criteria

- [ ] Estimate is explainable (factors + range + confidence) and always labeled غیررسمی.
- [ ] No fabricated rank when data is insufficient or the feature is disabled.
- [ ] Report card reflects only real attempts/sessions in the selected period.
- [ ] Parent access respects the verified link; student sees only own data.
- [ ] PDF renders Persian correctly and includes the disclaimer.
- [ ] Gates green.

## Out of scope

- Official Konkoor integration or guarantees.
- What-if simulators.
- Historical estimate snapshots (future).
- Other exam systems (school term report cards from external data).

## Verification

```bash
cd backend && npm run lint:check && npm run test:ci && npm run build
npx prisma validate
npm run test:e2e -- --runInBand --forceExit
cd ../frontend && npm run lint && npm run build
```

## Suggested PRs

1. `feat(analytics): rank benchmark, estimate domain, and endpoint`
2. `feat(reports): report card endpoint and PDF`
3. `feat(reports): rank/report UI and desktop widgets`

## Progress log (2026-12-10) — done

- Benchmark seed hardened for Prisma 7 adapter; rank domain with traz 4000..10000, interpolation, ranges, percentile, confidence, and explicit non-official disclaimer.
- `EstimateRankUseCase` composes exam signals, study range, cohort distribution and benchmarks; `GET /dashboard/student/estimate` respects `RANK_ESTIMATION_ENABLED`.
- `GetReportCardUseCase` + RTL Persian PDF via the shared font; student self / verified parent access; period filters.
- Desktop `rankEstimate` widget; frontend `/reports` with period picker, parent child selector, factor bars and PDF download.
- Verified: rank domain specs, e2e estimate/report/PDF/denial, frontend lint/build.
