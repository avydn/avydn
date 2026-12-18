#!/bin/sh
# Regression tests for ops/staging/env-detect.sh (#131).
# Self-contained: throwaway fixture dirs only, no real .env files or secrets.
# Run from anywhere: sh ops/staging/env-detect.test.sh
set -u

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
DETECT="$SCRIPT_DIR/env-detect.sh"
[ -f "$DETECT" ] || { echo "FAIL: missing $DETECT" >&2; exit 1; }

TMP_ROOT=$(mktemp -d "${TMPDIR:-/tmp}/env-detect-test.XXXXXX") || exit 1
trap 'rm -rf "$TMP_ROOT"' EXIT HUP INT TERM

CASES=0
FAILS=0
CASE_DIR=""
CASE_NAME=""
CASE_ENV=""

start_case() { # $1 = name, $2 = optional extra env assignments for the run
  CASES=$((CASES + 1))
  CASE_NAME="$1"
  CASE_ENV="${2:-}"
  CASE_DIR="$TMP_ROOT/case-$CASES"
  mkdir -p "$CASE_DIR/bin"
  cp "$DETECT" "$CASE_DIR/env-detect.sh"
  # Fake docker on PATH: no containers unless a case overrides it, so the
  # host's real containers can never leak into the results.
  printf '#!/bin/sh\nexit 0\n' > "$CASE_DIR/bin/docker"
  chmod +x "$CASE_DIR/bin/docker"
}

file() { # $1 = filename; stdin = content
  cat > "$CASE_DIR/$1"
}

containers() { # stdin = container names printed by the fake docker
  { echo '#!/bin/sh'; sed 's/^/echo /'; echo 'exit 0'; } > "$CASE_DIR/bin/docker"
  chmod +x "$CASE_DIR/bin/docker"
}

expect() { # $1 = expected exit code; stdin = exact expected stdout
  want_exit=$1
  want_out=$(cat)
  # shellcheck disable=SC2086  # CASE_ENV is intentionally word-split KEY=VAL pairs
  got_out=$(cd "$CASE_DIR" && PATH="$CASE_DIR/bin:$PATH" \
    env -u NOVIS_ENV -u NOVIS_WHERE $CASE_ENV sh env-detect.sh 2>"$CASE_DIR/stderr")
  got_exit=$?
  if [ "$got_exit" -eq "$want_exit" ] && [ "$got_out" = "$want_out" ]; then
    echo "ok   - $CASE_NAME"
    return
  fi
  FAILS=$((FAILS + 1))
  echo "FAIL - $CASE_NAME"
  echo "       exit: got $got_exit, want $want_exit"
  if [ "$got_out" != "$want_out" ]; then
    printf '%s\n' "$want_out" > "$TMP_ROOT/want"
    printf '%s\n' "$got_out" > "$TMP_ROOT/got"
    echo "       --- want / +++ got"
    diff -u "$TMP_ROOT/want" "$TMP_ROOT/got" | tail -n +3 | sed 's/^/       /'
  fi
  if [ -s "$CASE_DIR/stderr" ]; then
    sed 's/^/       stderr: /' "$CASE_DIR/stderr"
  fi
}

# --- the reported bug: NOVIS_WHERE=server in .env.staging was "unknown" -----

start_case ".env.staging NOVIS_WHERE=server implies staging"
file .env.staging <<'EOF'
NOVIS_WHERE=server
EOF
expect 0 <<'EOF'
NOVIS_WHERE=server
NOVIS_ENV=staging
EOF

# --- marker keeps its current priority --------------------------------------

start_case ".server-marker staging"
file .server-marker <<'EOF'
staging
EOF
expect 0 <<'EOF'
NOVIS_WHERE=server
NOVIS_ENV=staging
EOF

start_case ".server-marker production"
file .server-marker <<'EOF'
production
EOF
expect 0 <<'EOF'
NOVIS_WHERE=server
NOVIS_ENV=production
EOF

start_case ".server-marker with CRLF is trimmed"
printf 'staging\r\n' > "$CASE_DIR/.server-marker"
expect 0 <<'EOF'
NOVIS_WHERE=server
NOVIS_ENV=staging
EOF

# --- NOVIS_WHERE=server in .env: guide, never guess --------------------------

start_case ".env NOVIS_WHERE=server without NOVIS_ENV is not guessed"
file .env <<'EOF'
NOVIS_WHERE=server
EOF
expect 2 <<'EOF'
NOVIS_WHERE=server
NOVIS_ENV=
hint=NOVIS_WHERE=server in .env does not name an environment; set NOVIS_ENV=staging (or production) in .env/.env.staging or export it
EOF

start_case ".env NOVIS_WHERE=server with NOVIS_ENV=staging"
file .env <<'EOF'
NOVIS_WHERE=server
NOVIS_ENV=staging
EOF
expect 0 <<'EOF'
NOVIS_WHERE=server
NOVIS_ENV=staging
EOF

# --- local ------------------------------------------------------------------

start_case ".env NOVIS_WHERE=local"
file .env <<'EOF'
NOVIS_WHERE=local
EOF
expect 0 <<'EOF'
NOVIS_WHERE=local
NOVIS_ENV=local
EOF

start_case "explicit NOVIS_WHERE=local beats the containers hint"
file .env <<'EOF'
NOVIS_WHERE=local
EOF
printf 'novis-api\nnovis-web\n' | containers
expect 0 <<'EOF'
NOVIS_WHERE=local
NOVIS_ENV=local
EOF

start_case "no files at all defaults to local"
expect 0 <<'EOF'
NOVIS_WHERE=local
NOVIS_ENV=local
EOF

start_case "development normalizes to local" "NOVIS_ENV=development"
expect 0 <<'EOF'
NOVIS_WHERE=local
NOVIS_ENV=local
EOF

# --- containers are the last hint only --------------------------------------

start_case "containers running with nothing configured asks a human"
printf 'novis-api\nnovis-web\n' | containers
expect 2 <<'EOF'
NOVIS_WHERE=unknown
NOVIS_ENV=local
hint=novis containers are running but no marker/var — confirm environment with a human
EOF

# --- tolerant dotenv parsing ------------------------------------------------

start_case "export, double quotes and trailing spaces"
file .env.staging <<'EOF'
export NOVIS_WHERE="server"   
EOF
expect 0 <<'EOF'
NOVIS_WHERE=server
NOVIS_ENV=staging
EOF

start_case "single quotes"
file .env.staging <<'EOF'
NOVIS_WHERE='server'
EOF
expect 0 <<'EOF'
NOVIS_WHERE=server
NOVIS_ENV=staging
EOF

start_case "commented line ignored, inline comment stripped"
file .env.staging <<'EOF'
# NOVIS_WHERE=local
NOVIS_WHERE=server # inline comment
EOF
expect 0 <<'EOF'
NOVIS_WHERE=server
NOVIS_ENV=staging
EOF

start_case "CRLF line endings"
printf 'NOVIS_WHERE=server\r\n' > "$CASE_DIR/.env.staging"
expect 0 <<'EOF'
NOVIS_WHERE=server
NOVIS_ENV=staging
EOF

# --- explicit NOVIS_ENV wins over the where hint -----------------------------

start_case "NOVIS_ENV in .env.staging wins over the where hint"
file .env.staging <<'EOF'
NOVIS_WHERE=server
NOVIS_ENV=production
EOF
expect 0 <<'EOF'
NOVIS_WHERE=server
NOVIS_ENV=production
EOF

start_case "real NOVIS_ENV beats dotenv" "NOVIS_ENV=staging"
file .env <<'EOF'
NOVIS_WHERE=local
EOF
expect 0 <<'EOF'
NOVIS_WHERE=server
NOVIS_ENV=staging
EOF

start_case ".env where hint plus .env.staging NOVIS_ENV"
file .env <<'EOF'
NOVIS_WHERE=server
EOF
file .env.staging <<'EOF'
NOVIS_ENV=staging
EOF
expect 0 <<'EOF'
NOVIS_WHERE=server
NOVIS_ENV=staging
EOF

start_case ".env where hint is read before .env.staging"
file .env <<'EOF'
NOVIS_WHERE=local
EOF
file .env.staging <<'EOF'
NOVIS_WHERE=server
EOF
expect 0 <<'EOF'
NOVIS_WHERE=local
NOVIS_ENV=local
EOF

# --- invalid values are reported, not guessed -------------------------------

start_case "NOVIS_WHERE=bogus is reported"
file .env.staging <<'EOF'
NOVIS_WHERE=bogus
EOF
expect 2 <<'EOF'
NOVIS_WHERE=unknown
NOVIS_ENV=
hint=NOVIS_WHERE must be server or local (got: bogus)
EOF

start_case "invalid NOVIS_ENV is reported" "NOVIS_ENV=bogus"
expect 2 <<'EOF'
NOVIS_WHERE=unknown
NOVIS_ENV=bogus
hint=set NOVIS_ENV or .server-marker to one of: local, staging, production
EOF

# ---------------------------------------------------------------------------

if [ "$FAILS" -eq 0 ]; then
  echo "PASS: $CASES cases"
else
  echo "FAIL: $FAILS/$CASES cases failed"
  exit 1
fi
