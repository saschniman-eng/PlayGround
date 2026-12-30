#!/usr/bin/env bash
set -euo pipefail

: "${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR to an output directory outside the source tree}"

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
RUNTIME_DIR="${RUNTIME_DIR:-/home/runner/work/_temp/omgithub-runtime}"

/usr/bin/time -p mkdir -p "$CAPTURE_DIR"
case "$(/usr/bin/time -p realpath "$CAPTURE_DIR")/" in
  "$PROJECT_ROOT"/*) echo "CAPTURE_DIR must be outside $PROJECT_ROOT" >&2; exit 1 ;; esac

export CAPTURE_URL CAPTURE_DIR RUNTIME_DIR
export CAPTURE_STRICT=1
/usr/bin/time -p node "$RUNTIME_DIR/scripts/default-capture.mjs"
