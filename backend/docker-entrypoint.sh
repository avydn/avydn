#!/bin/sh
set -e

# No schema changes on startup (#26): migrations run only via the explicit
# one-shot `migrate` compose service or staging deploy.sh (backup first).
# A plain container restart/reboot must never alter the database schema.
echo "Starting Novis API..."
exec node dist/main.js
