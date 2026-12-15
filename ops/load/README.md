# Load-test baselines (k6)

Scripts and local baseline numbers for the rate-limit discussion (issue #5).
These are **measurement baselines, not CI gates** — thresholds are loose on purpose.

## Scripts

| Script | What it does |
|---|---|
| `read-paths.js` | `GET /health`, `GET /billing/plans` (auth-guarded at class level), `GET /conversations`, `GET /conversations/quota` with a fresh registered user. Tunable via `VUS`, `DURATION`, `SLEEP` env vars. |
| `login.js` | Wrong-password `POST /auth/login` from one IP; metric `login_rate_limited` observes the 10/60s auth throttle. |

Not covered: chat message sending (needs a real `LLM_API_KEY`; locally the tutor returns 503 by design).

## How to run

```bash
# k6 binary: https://github.com/grafana/k6/releases (or your package manager)
cd backend && npm run build && node dist/main.js   # local API on :3001 with backend/.env
BASE_URL=http://127.0.0.1:3001/api/v1 k6 run ops/load/read-paths.js
VUS=1 DURATION=20s SLEEP=1 BASE_URL=http://127.0.0.1:3001/api/v1 k6 run ops/load/read-paths.js  # unthrottled baseline
BASE_URL=http://127.0.0.1:3001/api/v1 k6 run ops/load/login.js
```

## Baseline results (2026-12-15, local dev machine)

Environment caveats: loopback only (all VUs share one source IP, so the per-IP
throttler is the dominant signal), host PostgreSQL, fake providers, no LLM key.

| Run | Setup | Requests | Duration p95 | Failed | Notes |
|---|---|---|---|---|---|
| read-paths (clean) | 1 VU, 20s, sleep 1s | 81 | 7.18ms (avg 6.01ms) | 0% (checks 101/101) | Unthrottled latency baseline |
| read-paths (saturation) | 10 VU, 30s, sleep 0.2s | 5,861 (~194/s) | 2.73ms | 69.9% | Dominated by global throttle 120/60s per IP → 429s are fast/cheap; checks succeeded 25.5% |
| login | 5 VU, 20s | 61,266 (~3,063/s) | 2.6ms | 100% are 401/429 by design | `login_rate_limited` = **99.98%** — the 10/60s auth limit engages almost immediately from one IP, as intended |

## Rate-limit decision

Keep the current limits (global 120/60s; auth/login family 10/60s; chat 20/60s).
Local read-path latency is single-digit milliseconds, so limits — not handler
cost — are the binding constraint under same-IP load. Before any tuning,
re-run these scripts against staging with realistic per-user IPs and compare;
only then adjust numbers with data (in particular, confirm the global
120/60s per-IP cap is right for NAT/shared school networks).
