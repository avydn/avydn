#!/bin/sh
# Detect LOCAL vs SERVER checkout. Read-only, prints no secrets.
# Trust order: real env var -> .server-marker -> NOVIS_ENV/NOVIS_WHERE in
# .env / .env.staging -> running containers as a hint only.
#
# NOVIS_ENV names the environment: local, staging or production.
# NOVIS_WHERE is only a server/local hint (server|local), never an env name:
#   - .env.staging belongs to the staging server, so NOVIS_WHERE=server there
#     implies NOVIS_ENV=staging;
#   - in .env, NOVIS_WHERE=server must be paired with NOVIS_ENV=staging (or
#     production) - the script never guesses an environment.
#
# Local machine (once, by a human): NOVIS_WHERE=local in .env (gitignored)
# Server (once per server checkout, by a human):
#   echo staging > .server-marker   # or: production
#   # or: NOVIS_WHERE=server (+ NOVIS_ENV=staging) in .env.staging
#   # alternative: export NOVIS_ENV=staging in the shell profile
# Usage: sh ops/staging/env-detect.sh   (run from the repo root)
set -eu

# Read a single key from a dotenv-style file without sourcing or printing values.
# Tolerates `export `, quotes, surrounding whitespace and inline `# comments`;
# commented-out lines never match. Prints nothing when the key is absent.
dotenv_get() {
  # $1 = file, $2 = key
  [ -f "$1" ] || return 0
  sed -nE "s/^[[:space:]]*(export[[:space:]]+)?$2[[:space:]]*=[[:space:]]*(.*)$/\2/p" "$1" 2>/dev/null |
    head -n 1 |
    sed -E "s/[[:space:]]+#.*\$//; s/[[:space:]]+\$//; s/^\"(.*)\"\$/\1/; s/^'(.*)'\$/\1/"
}

ENV_NAME="${NOVIS_ENV:-}"
MARKER_ENV=""
if [ -f .server-marker ]; then
  MARKER_ENV="$(head -n 1 .server-marker 2>/dev/null | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//' || true)"
fi

WHERE_HINT=""
WHERE_SOURCE=""
if [ -z "$ENV_NAME" ] && [ -z "$MARKER_ENV" ]; then
  for f in .env .env.staging; do
    if [ -z "$ENV_NAME" ]; then
      ENV_NAME="$(dotenv_get "$f" NOVIS_ENV)"
    fi
    if [ -z "$WHERE_HINT" ]; then
      WHERE_HINT="$(dotenv_get "$f" NOVIS_WHERE)"
      if [ -n "$WHERE_HINT" ]; then
        WHERE_SOURCE="$f"
      fi
    fi
  done
fi

# An explicit environment name wins; the marker is next; NOVIS_WHERE only
# decides when neither named the environment.
ENV_OUT="$ENV_NAME"
if [ -z "$ENV_OUT" ] && [ -n "$MARKER_ENV" ]; then
  ENV_OUT="$MARKER_ENV"
fi

if [ -z "$ENV_OUT" ]; then
  case "$WHERE_HINT" in
    server)
      if [ "$WHERE_SOURCE" = ".env.staging" ]; then
        ENV_OUT="staging"
      else
        # .env is shared by local and server checkouts: ask, never guess.
        echo "NOVIS_WHERE=server"
        echo "NOVIS_ENV="
        echo "hint=NOVIS_WHERE=server in ${WHERE_SOURCE:-the environment} does not name an environment; set NOVIS_ENV=staging (or production) in .env/.env.staging or export it"
        exit 2
      fi
      ;;
    "" | local) ENV_OUT="local" ;;
    *)
      echo "NOVIS_WHERE=unknown"
      echo "NOVIS_ENV="
      echo "hint=NOVIS_WHERE must be server or local (got: $WHERE_HINT)"
      exit 2
      ;;
  esac
fi

WHERE="local"
case "$ENV_OUT" in
  staging | production) WHERE="server" ;;
  local | development | test) WHERE="local" ;;
  *)
    echo "NOVIS_WHERE=unknown"
    echo "NOVIS_ENV=$ENV_OUT"
    echo "hint=set NOVIS_ENV or .server-marker to one of: local, staging, production"
    exit 2
    ;;
esac

# Containers are the last hint only: with no env name, marker or where hint at
# all, a running Novis stack means this host may be the server - ask a human.
if [ "$WHERE" = "local" ] && [ -z "$ENV_NAME$MARKER_ENV$WHERE_HINT" ] &&
  command -v docker >/dev/null 2>&1; then
  if docker ps --format '{{.Names}}' 2>/dev/null | grep -Eq 'novis-(api|web|nginx)'; then
    echo "NOVIS_WHERE=unknown"
    echo "NOVIS_ENV=$ENV_OUT"
    echo "hint=novis containers are running but no marker/var — confirm environment with a human"
    exit 2
  fi
fi

case "$ENV_OUT" in
  local | development | test) ENV_OUT="local" ;;
esac

echo "NOVIS_WHERE=$WHERE"
echo "NOVIS_ENV=$ENV_OUT"
