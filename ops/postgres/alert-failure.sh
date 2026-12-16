#!/bin/sh
# Failure alert for a Novis systemd unit (issue #30).
# Invoked by the template unit novis-backup-alert@.service via OnFailure:
#   novis-backup-alert@<failed-unit-prefix>.service
# Always writes to the journal (stdout/stderr) so the failure is visible
# even without a webhook. If ALERT_WEBHOOK is set (via .env.staging
# EnvironmentFile), also POSTs a JSON {"text": ...} notification,
# best-effort: a missing/failing curl never turns the alert unit itself
# into a failure and never suppresses the journal record.
# Usage: sh ops/postgres/alert-failure.sh <failed-unit-name>
set -u

FAILED_UNIT="${1:-unknown-unit}"
ALERT_WEBHOOK="${ALERT_WEBHOOK:-}"

echo "ALERT: systemd unit failed: $FAILED_UNIT"

if [ -n "$ALERT_WEBHOOK" ]; then
  if command -v curl >/dev/null 2>&1; then
    curl -sS --max-time 15 -X POST -H 'Content-Type: application/json' \
      -d "{\"text\":\"Novis systemd unit failed: $FAILED_UNIT\"}" "$ALERT_WEBHOOK" >/dev/null 2>&1 \
      || echo "ALERT: webhook POST failed for $FAILED_UNIT (journal record above is authoritative)"
  else
    echo "ALERT: ALERT_WEBHOOK is set but curl is not available; journal record only"
  fi
else
  echo "ALERT: no ALERT_WEBHOOK configured; journal record only"
fi

exit 0
