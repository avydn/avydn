#!/bin/sh
set -e

echo "Applying Prisma migrations..."
./node_modules/.bin/prisma migrate deploy

echo "Starting Novis API..."
exec node dist/main.js
