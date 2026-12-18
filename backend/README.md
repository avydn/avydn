# Novis Backend

NestJS modular monolith for the Edu Smart / Novis platform (Scope 1).

## Stack

- NestJS 11 + Fastify
- PostgreSQL 16 + pgvector (via Docker)
- Prisma 7
- Redis 7 + BullMQ (ready)
- MinIO (S3-compatible object storage)
- OpenAPI / Swagger at `/docs`

## Prerequisites

- Node.js 22.12+
- Docker Desktop (for Postgres, Redis, MinIO)

## Quick start (API + local Node)

```bash
# 1. Copy env
cp .env.example .env

# 2. Start infrastructure only
docker compose up -d

# 3. Generate Prisma client & apply schema
npm run prisma:generate
npm run prisma:migrate

# 4. Run API (default http://localhost:3001)
npm run start:dev
```

For the full stack (web + API + infra) in containers, use the root `docker-compose.yml` instead.

Useful endpoints:

- Liveness: `GET /health`
- Readiness: `GET /ready`
- Swagger: `http://localhost:3001/docs`
- API prefix: `/api/v1`

## Scripts

| Script | Description |
|---|---|
| `npm run start:dev` | Watch mode |
| `npm run build` | Compile |
| `npm run start:prod` | Run compiled app |
| `npm run prisma:generate` | Generate Prisma Client |
| `npm run prisma:migrate` | Create/apply migrations |
| `npm run prisma:studio` | Prisma Studio |
| `docker compose up -d` | Start Postgres, Redis, MinIO |

## Project layout

```
backend/
  src/
    common/          # config, shared utilities, auth primitives
    modules/         # bounded-context modules (health, profile, …)
    prisma/          # Prisma Nest module
    generated/       # Prisma Client (generated, gitignored)
  prisma/            # schema & migrations
  docker-compose.yml
```

## Profile module (`/api/v1/me`)

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/me` | Current user profile |
| `PATCH` | `/api/v1/me` | Update / complete profile (student grade+subjects, parent child invite) |
| `GET` | `/api/v1/me/children` | Linked children (parent only) |

## Auth module (`/api/v1/auth`)

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/v1/auth/register` | Register student/parent |
| `POST` | `/api/v1/auth/login` | Email + password login |
| `POST` | `/api/v1/auth/refresh` | Rotate refresh token |
| `POST` | `/api/v1/auth/logout` | Revoke refresh session |
| `POST` | `/api/v1/auth/password/reset` | Request reset (MVP: no email yet) |

Protected routes expect `Authorization: Bearer <access-jwt>`.

In `development` / `test` only, `Authorization: Bearer <user-uuid>` is still accepted for local tooling.
