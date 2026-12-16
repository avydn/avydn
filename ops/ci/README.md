# GitLab CI/CD (Novis) — DORMANT reference

> 2026-10-13: the repo moved back to GitHub. This file + `.gitlab-ci.yml`
> no longer run — they are kept only as the job-parity reference
> (backend, frontend, integration, docker) until the GitHub Actions
> workflow is restored.

# GitLab CI/CD (Novis)

Source of truth for CI is `.gitlab-ci.yml` at the repo root. The former
`.github/workflows/ci.yml` was removed when the repo moved to GitLab
(`ssh://git@git.poorteghal.ir:2224/poorteghal/novis.git`).

## Pipeline shape

| Stage | Job | What it does |
| --- | --- | --- |
| `verify` | `backend` | Persian-font check, `prisma validate/generate`, `lint:check`, unit tests + coverage artifact, build, font in `dist/` |
| `verify` | `frontend` | `npm run lint`, production build |
| `verify` | `security` | `npm audit --omit=dev --audit-level=high` for both packages (#34 audit gate; mirrors the GitHub `security` job minus CodeQL, which is GitHub-only) |
| `verify` | `docker` | 3× `docker compose config --quiet`, `nginx -t` on the real gateway config, buildx builds of the API + web images |
| `integration` | `integration` | pgvector/pgvector:pg16 service, `migrate deploy` + `migrate status`, e2e suite |
| `deploy` | `deploy_staging` | manual, `main` only, `tags: [staging]` → `sh ops/staging/deploy.sh` |

`workflow.rules` limits pipelines to merge requests, the default branch, and
tags; `default.interruptible` replaces the old Actions cancel-in-progress, and
`deploy_staging` additionally carries `resource_group: novis-staging` so two
deploys can never overlap on one server.

Production is deliberately **not** in this file: prod deploys stay a manual,
human-gated action (`CONFIRM_PROD=yes`, AGENTS.md + skill `novis-staging`).

## Runner setup (one-time, on the GitLab host)

Docker executor, `privileged = true` (the `docker` job needs dind):

```bash
docker run -d --name gitlab-runner --restart always \
  -v /srv/gitlab-runner/config:/etc/gitlab-runner \
  -v /var/run/docker.sock:/var/run/docker.sock \
  gitlab/gitlab-runner:latest
docker exec -it gitlab-runner gitlab-runner register \
  --non-interactive \
  --url "https://git.poorteghal.ir" \
  --token "<registration-token from /admin/runners>" \
  --executor "docker" \
  --docker-image "docker:27-cli" \
  --docker-privileged=true \
  --run-untagged=false \
  --tag-list "novis" \
  --runner-tag-list "novis,dind"
```

The verify jobs (backend, frontend, docker, security) plus `integration` carry `tags: [novis]`, so a runner registered with
`--run-untagged=false` picks them up; `deploy_staging` carries `tags: [staging]`.
If privileged (dind) runners are separated later, add the extra tag to the
`docker` job only.

A **separate shell runner** is needed on the staging server for
`deploy_staging`, because that job must drive the host's docker/compose stack
(a dind runner would deploy into its own throwaway daemon):

```bash
# on the staging host, as a plain user in the docker group
gitlab-runner register --non-interactive \
  --url "https://git.poorteghal.ir" --token "<token>" \
  --executor "shell" --tag-list "staging"
```

Health-check dind access: `docker run --rm -v /var/run/docker.sock:/var/run/docker.sock docker:27-cli docker version`.

## Project settings (one-time, in the GitLab UI)

CI/CD variables (Settings → CI/CD → Variables) — protected + masked, no
secrets are needed for the verify jobs:

| Variable | Scope | Example | Used by |
| --- | --- | --- | --- |
| `STAGING_DIR` | Protected | `/srv/novis-staging` | `deploy_staging` (script default too) |
| `STAGING_HEALTH_URL` | Protected | `https://staging.example.ir` | `deploy_staging` health gate + environment URL |

The staging checkout must also contain `echo staging > .server-marker`: the
deploy script refuses to run unless `ops/staging/env-detect.sh` reports
`NOVIS_WHERE=server` / `NOVIS_ENV=staging`, so a local or unknown checkout fails
loudly instead of composing up.

Settings → Merge requests: enable **Pipelines must succeed**. This is the hard
requirement — GitLab (unlike Actions) has no aggregator job that re-checks the
other jobs' results, so if this switch is ever turned off, a red `main` can pass
review. As a second layer, require these checks in Settings → Repository →
Protected branches for `main`: `backend`, `frontend`, `docker`, `integration`, `security`.

The `staging` environment (already declared in the pipeline) is created on first
deploy; its deploy protection can stay at *everyone* — the job is manual and
`main`-only anyway. Production has no job in this pipeline at all.

## Running it locally

`ops/ci` has no local runner. Before pushing, run the same commands the jobs do:

```bash
cd backend && npm ci && npx prisma validate && npx prisma generate \
  && npm run lint:check && npm run test:ci && npm run build
cd ../frontend && npm ci && npm run lint && npm run build
cd .. && docker compose -f docker-compose.yml config --quiet \
  && docker compose -f docker-compose.dev.yml config --quiet \
  && docker compose -f backend/docker-compose.yml config --quiet
```

The staging deploy can also be run by hand on the server with the same script
and order the CI job uses — see `ops/staging/README.md`.