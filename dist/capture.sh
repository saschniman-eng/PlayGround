#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"
: "${RUNTIME_DIR:?RUNTIME_DIR must point to the worker runtime}"
: "${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR to the evidence output directory}"

/usr/bin/time -p test -f "$RUNTIME_DIR/scripts/default-capture.mjs"
/usr/bin/time -p mkdir -p "$CAPTURE_DIR"
# Strict mode turns uncaught page errors and failed same-origin requests into a rendering failure.
export CAPTURE_STRICT=1
set +e
/usr/bin/time -p node "$RUNTIME_DIR/scripts/default-capture.mjs"
CAPTURE_STATUS=$?
set -e
if (( CAPTURE_STATUS != 0 )); then
  exit "$CAPTURE_STATUS"
fi
/usr/bin/time -p test -s "$CAPTURE_DIR/final-desktop.png"
/usr/bin/time -p test -s "$CAPTURE_DIR/final-mobile.png"
