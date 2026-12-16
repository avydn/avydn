#!/bin/sh
set -e

echo "Generating Prisma client..."
npx prisma generate

# No schema changes on startup (#26): migrations run only via the explicit
# one-shot `migrate` compose service (`docker compose run --rm migrate`).
echo "Starting Novis API (watch)..."
exec npm run start:dev
